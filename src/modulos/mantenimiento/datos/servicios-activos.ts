import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { enviarMensaje } from "@/nucleo/mensajeria";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_ESTATUS_ACTIVO,
  activosDelRecall,
  cuerpoDeAvisoRecall,
  repartirRecall,
  type FiltroRecall,
} from "../dominio/activos";
import {
  darSalida,
  errorAlAbrirOrden,
  errorAlDarSalida,
  errorAlDiagnosticar,
  errorAlIngresar,
  ingresar,
  ingresoAbierto,
} from "../dominio/talleres";
import type {
  Activo,
  IngresoATaller,
  OrdenDeMantenimiento,
  Recall,
  Sede,
} from "../dominio/tipos";
import {
  repoActivos,
  repoCentros,
  repoIngresos,
  repoOrdenes,
  repoRecalls,
  repoSedes,
  repoTiposDeEquipo,
} from "./repositorios";
import { crearOrden, type EntradaOrden } from "./servicios";

/*
 * Servicios de activos, talleres y recall (decisiones 11 a 13). Como los de
 * órdenes, no consultan permisos: los aplican las pantallas.
 */

const NO_ENCONTRADO = "No se encontró el registro. Puede que alguien lo haya eliminado.";

async function activoDe(id: string): Promise<Activo> {
  const activo = await repoActivos.obtener(id);
  if (!activo) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (activo)`);
  return activo;
}

async function sedeDe(id: string): Promise<Sede> {
  const sede = await repoSedes.obtener(id);
  if (!sede) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (taller o almacén)`);
  return sede;
}

async function ingresoAbiertoDe(activo: Activo): Promise<IngresoATaller> {
  const ingreso = ingresoAbierto(activo.id, await repoIngresos.listar());
  if (!ingreso)
    throw new ErrorDeNegocio(`El activo ${activo.serie} no tiene un ingreso abierto.`);
  return ingreso;
}

async function registrarEstado(
  activo: Activo,
  anterior: Activo["estatus"],
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoActivos.coleccion,
    etiqueta: "Activos",
    entidadId: activo.id,
    descripcion: `${activo.serie}: ${ETIQUETA_ESTATUS_ACTIVO[anterior]} → ${ETIQUETA_ESTATUS_ACTIVO[activo.estatus]}`,
  });
}

/* ------------------------------------------------------------------ Activos */

/** Lo que se captura de un activo; su ubicación y estatus cambian solo con los flujos de taller. */
export interface EntradaActivo {
  serie: string;
  tipoClave: string;
  componenteClave?: string;
  descripcion: string;
  fechaCompra: FechaISO;
  fechaFabricacion?: FechaISO;
  proveedorId?: string;
  garantiaHasta?: FechaISO;
  certificacionHasta?: FechaISO;
  horasDeUso?: number;
}

async function validarActivo(entrada: EntradaActivo, id?: string): Promise<void> {
  const serie = entrada.serie.trim();
  if (!serie) throw new ErrorDeNegocio("Escribe el número de serie.");
  if (!entrada.descripcion.trim()) throw new ErrorDeNegocio("Escribe la descripción.");
  if (!entrada.fechaCompra) throw new ErrorDeNegocio("Captura la fecha de compra.");
  const tipo = (await repoTiposDeEquipo.listarTodas()).find(
    (t) => t.clave === entrada.tipoClave,
  );
  if (!tipo) throw new ErrorDeNegocio("Elige un tipo de equipo del catálogo.");
  if (
    entrada.componenteClave &&
    !tipo.componentes.some((c) => c.clave === entrada.componenteClave)
  ) {
    throw new ErrorDeNegocio(`${tipo.nombre} no tiene ese componente.`);
  }
  if (
    entrada.horasDeUso !== undefined &&
    (!Number.isFinite(entrada.horasDeUso) || entrada.horasDeUso < 0)
  ) {
    throw new ErrorDeNegocio("Las horas de uso no pueden ser negativas.");
  }
  const repetida = (await repoActivos.listarTodas()).some(
    (a) => a.id !== id && a.serie.toUpperCase() === serie.toUpperCase(),
  );
  if (repetida) throw new ErrorDeNegocio(`Ya existe un activo con la serie ${serie}.`);
}

function datosDeActivo(entrada: EntradaActivo) {
  return {
    serie: entrada.serie.trim(),
    tipoClave: entrada.tipoClave,
    componenteClave: entrada.componenteClave || undefined,
    descripcion: entrada.descripcion.trim(),
    fechaCompra: entrada.fechaCompra,
    fechaFabricacion: entrada.fechaFabricacion || undefined,
    proveedorId: entrada.proveedorId || undefined,
    garantiaHasta: entrada.garantiaHasta || undefined,
    certificacionHasta: entrada.certificacionHasta || undefined,
    horasDeUso: entrada.horasDeUso,
  };
}

/** Da de alta un activo disponible en un almacén de la sucursal. */
export async function crearActivo(
  entrada: EntradaActivo,
  almacenId: string,
): Promise<Activo> {
  await validarActivo(entrada);
  if (!almacenId) throw new ErrorDeNegocio("Elige el almacén al que entra el activo.");
  const almacen = await sedeDe(almacenId);
  if (almacen.tipo !== "ALMACEN")
    throw new ErrorDeNegocio("El alta de un activo va a un almacén.");
  return repoActivos.crear({
    ...datosDeActivo(entrada),
    sucursalId: almacen.sucursalId,
    zona: almacen.zona,
    ubicacion: { tipo: "ALMACEN", id: almacen.id, nombre: almacen.nombre },
    estatus: "DISPONIBLE",
    movimientos: [],
  });
}

export async function editarActivo(id: string, entrada: EntradaActivo): Promise<Activo> {
  await activoDe(id);
  await validarActivo(entrada, id);
  return repoActivos.actualizar(id, datosDeActivo(entrada));
}

/** Registra las horas del horómetro (a mano: no hay lectura automática); nunca bajan. */
export async function registrarHoras(id: string, horas: number): Promise<Activo> {
  const activo = await activoDe(id);
  if (!Number.isFinite(horas) || horas < 0) {
    throw new ErrorDeNegocio("Las horas de uso no pueden ser negativas.");
  }
  if (activo.horasDeUso !== undefined && horas < activo.horasDeUso) {
    throw new ErrorDeNegocio(
      `El horómetro no baja: la última lectura fue de ${activo.horasDeUso} horas.`,
    );
  }
  return repoActivos.actualizar(id, { horasDeUso: horas });
}

/* ------------------------------------------------------------------ Talleres */

/** Ingresa un activo disponible u operando a un taller: queda por diagnosticar. */
export async function ingresarATaller(
  activoId: string,
  sedeId: string,
  motivo: string,
): Promise<IngresoATaller> {
  const activo = await activoDe(activoId);
  const sede = await sedeDe(sedeId);
  const error = errorAlIngresar(activo, sede, motivo);
  if (error) throw new ErrorDeNegocio(error);
  const { hoy } = contextoDatos();
  const cambios = ingresar(activo, sede, hoy, motivo);
  const actualizado = await repoActivos.actualizar(activo.id, cambios.activo);
  const ingreso = await repoIngresos.crear({
    ...cambios.ingreso,
    sucursalId: sede.sucursalId,
  });
  await registrarEstado(actualizado, activo.estatus);
  return ingreso;
}

export async function diagnosticar(
  activoId: string,
  diagnostico: string,
): Promise<Activo> {
  const activo = await activoDe(activoId);
  const error = errorAlDiagnosticar(activo, diagnostico);
  if (error) throw new ErrorDeNegocio(error);
  const ingreso = await ingresoAbiertoDe(activo);
  await repoIngresos.actualizar(ingreso.id, {
    diagnostico: diagnostico.trim(),
    fechaDiagnostico: contextoDatos().hoy,
  });
  const actualizado = await repoActivos.actualizar(activo.id, {
    estatus: "DIAGNOSTICADO",
  });
  await registrarEstado(actualizado, activo.estatus);
  return actualizado;
}

/**
 * Abre la orden de un activo diagnosticado en el centro `TALLER` de su sede:
 * el activo queda en taller y la orden se liga a su ingreso.
 */
export async function abrirOrdenDeTaller(
  activoId: string,
  entrada: Omit<EntradaOrden, "centroId" | "activoId" | "sedeId">,
): Promise<OrdenDeMantenimiento> {
  const activo = await activoDe(activoId);
  const error = errorAlAbrirOrden(activo);
  if (error) throw new ErrorDeNegocio(error);
  const ingreso = await ingresoAbiertoDe(activo);
  const centro = (await repoCentros.listar()).find(
    (c) => c.tipo === "TALLER" && c.referencia?.id === ingreso.sedeId,
  );
  if (!centro) throw new ErrorDeNegocio("El taller no tiene un centro de mantenimiento.");
  const orden = await crearOrden({
    ...entrada,
    centroId: centro.id,
    activoId: activo.id,
    sedeId: ingreso.sedeId,
  });
  await repoIngresos.actualizar(ingreso.id, { ordenId: orden.id });
  const actualizado = await repoActivos.actualizar(activo.id, { estatus: "EN_TALLER" });
  await registrarEstado(actualizado, activo.estatus);
  return orden;
}

/** Da salida a un activo sin órdenes abiertas: regresa disponible al almacén elegido. */
export async function darSalidaDeTaller(
  activoId: string,
  almacenId: string,
): Promise<Activo> {
  const activo = await activoDe(activoId);
  if (!almacenId) throw new ErrorDeNegocio("Elige el almacén al que regresa.");
  const almacen = await sedeDe(almacenId);
  const error = errorAlDarSalida(activo, await repoOrdenes.listar(), almacen);
  if (error) throw new ErrorDeNegocio(error);
  const ingreso = await ingresoAbiertoDe(activo);
  const { hoy } = contextoDatos();
  await repoIngresos.actualizar(ingreso.id, { fechaSalida: hoy });
  const actualizado = await repoActivos.actualizar(
    activo.id,
    darSalida(activo, almacen, hoy),
  );
  await registrarEstado(actualizado, activo.estatus);
  return actualizado;
}

/* -------------------------------------------------------------------- Recall */

/**
 * Emite un recall de la sucursal activa y avisa por WhatsApp (simulado) al
 * contacto de cada taller o almacén con equipos afectados; los que están con
 * un cliente o en una obra se listan sin aviso (decisión 13).
 */
export async function crearRecall(titulo: string, filtro: FiltroRecall): Promise<Recall> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio("Elige una sucursal para emitir el recall.");
  }
  const limpio = titulo.trim();
  if (!limpio) throw new ErrorDeNegocio("Escribe el título del recall.");
  const afectados = activosDelRecall(await repoActivos.listar(), filtro);
  if (afectados.length === 0)
    throw new ErrorDeNegocio("El recall no afecta a ningún activo.");
  const reparto = repartirRecall(afectados, await repoSedes.listar());
  const recall = await repoRecalls.crear({
    titulo: limpio,
    ...(filtro.proveedorId ? { proveedorId: filtro.proveedorId } : {}),
    ...(filtro.compraDesde ? { compraDesde: filtro.compraDesde } : {}),
    ...(filtro.compraHasta ? { compraHasta: filtro.compraHasta } : {}),
    ...(filtro.prefijoSerie?.trim() ? { prefijoSerie: filtro.prefijoSerie.trim() } : {}),
    activoIds: afectados.map((a) => a.id),
    avisos: [],
  });
  const avisos = [];
  for (const { sede, activos } of reparto.porSede) {
    const mensaje = await enviarMensaje({
      canal: "WHATSAPP",
      destinatario: { nombre: sede.responsable, contacto: sede.contacto },
      cuerpo: cuerpoDeAvisoRecall(
        limpio,
        sede,
        activos.map((a) => a.serie),
      ),
      origen: { modulo: "mantenimiento", id: recall.id, etiqueta: `Recall: ${limpio}` },
      automatico: false,
      sucursalId: sede.sucursalId,
    });
    avisos.push({ sedeId: sede.id, mensajeId: mensaje.id });
  }
  return repoRecalls.actualizar(recall.id, { avisos });
}
