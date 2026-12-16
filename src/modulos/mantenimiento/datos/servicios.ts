import { repoFacturasSat } from "@/modulos/finanzas";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import {
  cancelarSolicitud,
  repoAutorizaciones,
  solicitarAutorizacion,
  type Autorizacion,
} from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { equipoDeOrden } from "../dominio/activos";
import {
  ETIQUETA_ESTADO_ORDEN,
  PREFIJO_FOLIO_ORDEN,
  aplicarTransicion,
  errorDeLiga,
  errorDeTransicion,
} from "../dominio/ordenes";
import {
  accionAlCancelar,
  accionAlGuardar,
  accionAlIniciar,
  excedenteDeOrden,
  situacionSobregiro,
  sobregiroVigente,
  solicitudDeSobregiro,
} from "../dominio/presupuesto";
import { normalizarMeses, ordenDePlan, planesPorGenerar } from "../dominio/preventivo";
import type {
  CategoriaMantenimiento,
  CentroDeMantenimiento,
  EstatusOrden,
  OrdenDeMantenimiento,
  PlanPreventivo,
  PresupuestoDeMantenimiento,
  TipoOrden,
} from "../dominio/tipos";
import {
  repoActivos,
  repoCentros,
  repoOrdenes,
  repoPlanes,
  repoPresupuestos,
} from "./repositorios";

/*
 * Servicios de órdenes, presupuesto y programa preventivo. No consultan
 * permisos (decisión 18): los aplican las pantallas; aquí solo van las reglas
 * de negocio, así la tarea de preventivos, que corre como `sistema`, opera igual.
 */

const NO_ENCONTRADO = "No se encontró el registro. Puede que alguien lo haya eliminado.";
const ETIQUETA_ORDENES = "Órdenes de mantenimiento";
/** Motivo de la solicitud que se pide sola al iniciar una orden que pasa el presupuesto. */
const MOTIVO_AL_INICIAR =
  "Se pidió al iniciar la orden: su costo pasa el presupuesto del centro.";

async function ordenDe(id: string): Promise<OrdenDeMantenimiento> {
  const orden = await repoOrdenes.obtener(id);
  if (!orden) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (orden)`);
  return orden;
}

async function centroDe(id: string): Promise<CentroDeMantenimiento> {
  const centro = await repoCentros.obtener(id);
  if (!centro) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (centro de mantenimiento)`);
  return centro;
}

async function registrarEstado(
  orden: OrdenDeMantenimiento,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoOrdenes.coleccion,
    etiqueta: ETIQUETA_ORDENES,
    entidadId: orden.id,
    descripcion: `${orden.folio}: ${descripcion}`,
  });
}

/** El excedente de la orden y su autorización vigente, con los datos de todas las sucursales. */
async function sobregiroDe(
  orden: Parameters<typeof excedenteDeOrden>[0],
): Promise<{ excedente: number; vigente: Autorizacion | undefined }> {
  const [ordenes, presupuestos, autorizaciones] = await Promise.all([
    repoOrdenes.listarTodas(),
    repoPresupuestos.listarTodas(),
    repoAutorizaciones.listarTodas(),
  ]);
  return {
    excedente: excedenteDeOrden(orden, ordenes, presupuestos, autorizaciones),
    vigente: orden.id ? sobregiroVigente(orden.id, autorizaciones) : undefined,
  };
}

async function pedirSobregiro(
  orden: OrdenDeMantenimiento,
  excedente: number,
  motivo: string,
): Promise<Autorizacion> {
  const centro = await centroDe(orden.centroId);
  const autorizacion = await solicitarAutorizacion(
    solicitudDeSobregiro(orden, centro.nombre, excedente, motivo),
  );
  await registrarEstado(
    orden,
    `sobregiro de ${formatMoneda(excedente)} enviado a autorizar (${autorizacion.folio})`,
  );
  return autorizacion;
}

/* ------------------------------------------------------------------ Órdenes */

/** Lo que se captura de una orden al crearla o editarla. */
export interface EntradaOrden {
  centroId: string;
  activoId?: string;
  equipo: string;
  titulo: string;
  descripcion: string;
  tipo: TipoOrden;
  horasObjetivo?: number;
  categoria: CategoriaMantenimiento;
  proveedorId?: string;
  sedeId?: string;
  fechaProgramada: FechaISO;
  costoEstimado: number;
  /** Lo pide la autorización si la orden deja al centro en sobregiro. */
  motivoSobregiro?: string;
}

async function validarEntrada(entrada: EntradaOrden): Promise<void> {
  if (!entrada.titulo.trim()) throw new ErrorDeNegocio("Escribe el título de la orden.");
  if (!entrada.equipo.trim()) throw new ErrorDeNegocio("Indica el equipo de la orden.");
  if (!entrada.fechaProgramada) throw new ErrorDeNegocio("Elige la fecha programada.");
  if (!Number.isFinite(entrada.costoEstimado) || entrada.costoEstimado < 0) {
    throw new ErrorDeNegocio("El costo estimado no puede ser negativo.");
  }
  if (
    entrada.horasObjetivo !== undefined &&
    (!Number.isFinite(entrada.horasObjetivo) || entrada.horasObjetivo <= 0)
  ) {
    throw new ErrorDeNegocio("Las horas objetivo deben ser mayores que cero.");
  }
  await centroDe(entrada.centroId);
  if (entrada.activoId && !(await repoActivos.obtener(entrada.activoId))) {
    throw new ErrorDeNegocio(`${NO_ENCONTRADO} (activo)`);
  }
}

function datosDeEntrada(entrada: EntradaOrden) {
  return {
    centroId: entrada.centroId,
    activoId: entrada.activoId || undefined,
    equipo: entrada.equipo.trim(),
    titulo: entrada.titulo.trim(),
    descripcion: entrada.descripcion.trim(),
    tipo: entrada.tipo,
    horasObjetivo: entrada.horasObjetivo,
    categoria: entrada.categoria,
    proveedorId: entrada.proveedorId || undefined,
    sedeId: entrada.sedeId || undefined,
    fechaProgramada: entrada.fechaProgramada,
    costoEstimado: entrada.costoEstimado,
  };
}

function exigirMotivo(motivo: string | undefined, excedente: number): string {
  const limpio = motivo?.trim();
  if (!limpio) {
    throw new ErrorDeNegocio(
      `La orden deja al centro ${formatMoneda(excedente)} por encima de su presupuesto: escribe el motivo para pedir la autorización.`,
    );
  }
  return limpio;
}

async function siguienteFolioDeOrden(): Promise<string> {
  const folios = (await repoOrdenes.listarTodas()).map((o) => o.folio);
  return siguienteFolio(PREFIJO_FOLIO_ORDEN, folios, anioDe(contextoDatos().hoy));
}

/** Crea una orden programada; si deja al centro en sobregiro, pide su autorización (decisión 6). */
export async function crearOrden(entrada: EntradaOrden): Promise<OrdenDeMantenimiento> {
  await validarEntrada(entrada);
  const datos = {
    ...datosDeEntrada(entrada),
    estatus: "PROGRAMADA" as const,
    evidenciaAntes: [],
    evidenciaDespues: [],
  };
  const { excedente } = await sobregiroDe(datos);
  const motivo = excedente > 0 ? exigirMotivo(entrada.motivoSobregiro, excedente) : "";
  // Sin sucursal elegida el repositorio rechaza la orden antes de pedir nada a la bandeja.
  const orden = await repoOrdenes.crear({
    ...datos,
    folio: await siguienteFolioDeOrden(),
  });
  if (excedente > 0) await pedirSobregiro(orden, excedente, motivo);
  return orden;
}

/**
 * Edita una orden programada. Si cambian el costo, el centro o la fecha, vuelve
 * a medir el sobregiro: pide la autorización, o reemplaza la PENDIENTE de menor
 * importe si quien edita la solicitó (decisión 6).
 */
export async function editarOrden(
  id: string,
  entrada: EntradaOrden,
): Promise<OrdenDeMantenimiento> {
  const actual = await ordenDe(id);
  if (actual.estatus !== "PROGRAMADA") {
    throw new ErrorDeNegocio("Solo se edita una orden programada.");
  }
  await validarEntrada(entrada);
  const datos = datosDeEntrada(entrada);
  const remide =
    datos.costoEstimado !== actual.costoEstimado ||
    datos.centroId !== actual.centroId ||
    datos.fechaProgramada !== actual.fechaProgramada;
  if (!remide) return repoOrdenes.actualizar(id, datos);

  const { excedente, vigente } = await sobregiroDe({ ...actual, ...datos });
  const accion = accionAlGuardar(excedente, vigente, contextoDatos().usuarioId);
  if (typeof accion === "object") throw new ErrorDeNegocio(accion.error);
  const motivo =
    accion === "NINGUNA" ? "" : exigirMotivo(entrada.motivoSobregiro, excedente);
  const editada = await repoOrdenes.actualizar(id, datos);
  if (accion === "REEMPLAZAR" && vigente) {
    await cancelarSolicitud(vigente.id);
  }
  if (accion !== "NINGUNA") await pedirSobregiro(editada, excedente, motivo);
  return editada;
}

/** Inicia una orden programada; un sobregiro sin autorizar la bloquea (decisión 6). */
export async function iniciarOrden(id: string): Promise<OrdenDeMantenimiento> {
  const orden = await ordenDe(id);
  const error = errorDeTransicion(orden, "EN_PROCESO");
  if (error) throw new ErrorDeNegocio(error);
  const { excedente, vigente } = await sobregiroDe(orden);
  const accion = accionAlIniciar(excedente, vigente);
  if (accion === "SOLICITAR_Y_BLOQUEAR") {
    const autorizacion = await pedirSobregiro(orden, excedente, MOTIVO_AL_INICIAR);
    throw new ErrorDeNegocio(
      `La orden pasa el presupuesto: se pidió la autorización ${autorizacion.folio}; podrás iniciarla cuando la autoricen.`,
    );
  }
  if (accion === "BLOQUEAR") {
    throw new ErrorDeNegocio(
      situacionSobregiro(excedente, vigente) === "PENDIENTE"
        ? "La orden espera la autorización de su sobregiro."
        : "El sobregiro de la orden fue rechazado o cancelado: solicítalo de nuevo o cancela la orden.",
    );
  }
  return transicionar(orden, "EN_PROCESO");
}

/** Finaliza una orden en proceso: exige foto de después y costo real (decisión 7). */
export async function finalizarOrden(
  id: string,
  costoReal: number,
): Promise<OrdenDeMantenimiento> {
  const orden = await ordenDe(id);
  const error = errorDeTransicion(orden, "FINALIZADA", costoReal);
  if (error) throw new ErrorDeNegocio(error);
  return transicionar(orden, "FINALIZADA", costoReal);
}

/**
 * Cancela una orden abierta. Su autorización PENDIENTE se cancela si quien
 * cancela la solicitó; si no, queda en la bandeja (decisión 6).
 */
export async function cancelarOrden(id: string): Promise<OrdenDeMantenimiento> {
  const orden = await ordenDe(id);
  const error = errorDeTransicion(orden, "CANCELADA");
  if (error) throw new ErrorDeNegocio(error);
  const vigente = sobregiroVigente(orden.id, await repoAutorizaciones.listarTodas());
  if (accionAlCancelar(vigente, contextoDatos().usuarioId) === "CANCELAR" && vigente) {
    await cancelarSolicitud(vigente.id);
  }
  return transicionar(orden, "CANCELADA");
}

async function transicionar(
  orden: OrdenDeMantenimiento,
  destino: EstatusOrden,
  costoReal?: number,
): Promise<OrdenDeMantenimiento> {
  const actualizada = await repoOrdenes.actualizar(
    orden.id,
    aplicarTransicion(orden, destino, { hoy: contextoDatos().hoy, costoReal }),
  );
  await registrarEstado(
    actualizada,
    `${ETIQUETA_ESTADO_ORDEN[orden.estatus]} → ${ETIQUETA_ESTADO_ORDEN[destino]}`,
  );
  return actualizada;
}

/** «Solicitar de nuevo»: la orden quedó bloqueada por un sobregiro rechazado o cancelado. */
export async function solicitarSobregiroDeNuevo(
  id: string,
  motivo: string,
): Promise<Autorizacion> {
  const orden = await ordenDe(id);
  if (orden.estatus !== "PROGRAMADA") {
    throw new ErrorDeNegocio("Solo se pide el sobregiro de una orden programada.");
  }
  const { excedente, vigente } = await sobregiroDe(orden);
  if (situacionSobregiro(excedente, vigente) !== "RECHAZADA" || excedente <= 0) {
    throw new ErrorDeNegocio(
      "La orden no tiene un sobregiro rechazado por pedir de nuevo.",
    );
  }
  return pedirSobregiro(orden, excedente, exigirMotivo(motivo, excedente));
}

/** Momento de la evidencia: antes de iniciar o después de terminar. */
export type MomentoEvidencia = "ANTES" | "DESPUES";

/** En qué estatus se captura cada evidencia. */
const ESTATUS_DE_EVIDENCIA: Readonly<Record<MomentoEvidencia, readonly EstatusOrden[]>> =
  {
    ANTES: ["PROGRAMADA", "EN_PROCESO"],
    DESPUES: ["EN_PROCESO"],
  };

function campoDeEvidencia(momento: MomentoEvidencia) {
  return momento === "ANTES" ? "evidenciaAntes" : "evidenciaDespues";
}

async function ordenParaEvidencia(
  id: string,
  momento: MomentoEvidencia,
): Promise<OrdenDeMantenimiento> {
  const orden = await ordenDe(id);
  if (!ESTATUS_DE_EVIDENCIA[momento].includes(orden.estatus)) {
    throw new ErrorDeNegocio(
      momento === "ANTES"
        ? "Las fotos de antes se suben antes de terminar la orden."
        : "Las fotos de después se suben con la orden en proceso.",
    );
  }
  return orden;
}

export async function agregarEvidencia(
  id: string,
  momento: MomentoEvidencia,
  adjunto: ArchivoAdjunto,
): Promise<OrdenDeMantenimiento> {
  const orden = await ordenParaEvidencia(id, momento);
  const campo = campoDeEvidencia(momento);
  return repoOrdenes.actualizar(id, { [campo]: [...orden[campo], adjunto] });
}

export async function quitarEvidencia(
  id: string,
  momento: MomentoEvidencia,
  adjuntoId: string,
): Promise<OrdenDeMantenimiento> {
  const orden = await ordenParaEvidencia(id, momento);
  const campo = campoDeEvidencia(momento);
  return repoOrdenes.actualizar(id, {
    [campo]: orden[campo].filter((a) => a.id !== adjuntoId),
  });
}

/** Liga una factura recibida del Buzón SAT a una orden lista; no toca cuentas por pagar (decisión 8). */
export async function ligarFactura(
  id: string,
  facturaId: string,
): Promise<OrdenDeMantenimiento> {
  const orden = await ordenDe(id);
  const [facturas, ordenes] = await Promise.all([
    repoFacturasSat.listarTodas(),
    repoOrdenes.listarTodas(),
  ]);
  const error = errorDeLiga(
    orden,
    facturas.find((f) => f.id === facturaId),
    ordenes,
  );
  if (error) throw new ErrorDeNegocio(error);
  return repoOrdenes.actualizar(id, { facturaSatId: facturaId });
}

export async function desligarFactura(id: string): Promise<OrdenDeMantenimiento> {
  const orden = await ordenDe(id);
  if (!orden.facturaSatId)
    throw new ErrorDeNegocio("La orden no tiene una factura ligada.");
  return repoOrdenes.actualizar(id, { facturaSatId: undefined });
}

/* -------------------------------------------------------------- Presupuesto */

/** Fija el monto de un centro en un año; si no tenía presupuesto, lo crea. */
export async function fijarPresupuesto(
  centroId: string,
  anio: number,
  monto: number,
): Promise<PresupuestoDeMantenimiento> {
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new ErrorDeNegocio("El presupuesto debe ser mayor que cero.");
  }
  if (!Number.isInteger(anio)) throw new ErrorDeNegocio("Elige un año válido.");
  const centro = await centroDe(centroId);
  const existente = (await repoPresupuestos.listar()).find(
    (p) => p.centroId === centroId && p.anio === anio,
  );
  return existente
    ? repoPresupuestos.actualizar(existente.id, { monto })
    : repoPresupuestos.crear({ centroId, anio, monto, sucursalId: centro.sucursalId });
}

/* ------------------------------------------------------- Programa preventivo */

export interface EntradaPlan {
  centroId: string;
  activoId?: string;
  titulo: string;
  categoria: CategoriaMantenimiento;
  meses: number[];
  proveedorId?: string;
  sedeId?: string;
  costoEstimado: number;
  activo: boolean;
}

/** Crea un plan preventivo, o lo edita si recibe su id. */
export async function guardarPlan(
  entrada: EntradaPlan,
  id?: string,
): Promise<PlanPreventivo> {
  if (!entrada.titulo.trim()) throw new ErrorDeNegocio("Escribe el título del plan.");
  if (!Number.isFinite(entrada.costoEstimado) || entrada.costoEstimado < 0) {
    throw new ErrorDeNegocio("El costo estimado no puede ser negativo.");
  }
  const meses = normalizarMeses(entrada.meses);
  if (!meses) throw new ErrorDeNegocio("Elige meses del 1 al 12.");
  const centro = await centroDe(entrada.centroId);
  const datos = {
    centroId: centro.id,
    activoId: entrada.activoId || undefined,
    titulo: entrada.titulo.trim(),
    categoria: entrada.categoria,
    meses,
    proveedorId: entrada.proveedorId || undefined,
    sedeId: entrada.sedeId || undefined,
    costoEstimado: entrada.costoEstimado,
    activo: entrada.activo,
  };
  return id
    ? repoPlanes.actualizar(id, datos)
    : repoPlanes.crear({ ...datos, sucursalId: centro.sucursalId });
}

/**
 * Crea la orden del mes de cada plan activo que toca y aún no la tiene
 * (decisión 9). Lee con `listar`: corre en la sucursal del contexto. No pide
 * autorizaciones: se piden al iniciar la orden.
 */
export async function generarPreventivos(hoy: FechaISO): Promise<OrdenDeMantenimiento[]> {
  const [planes, ordenes, centros, activos] = await Promise.all([
    repoPlanes.listar(),
    repoOrdenes.listar(),
    repoCentros.listar(),
    repoActivos.listar(),
  ]);
  const creadas: OrdenDeMantenimiento[] = [];
  for (const plan of planesPorGenerar(planes, ordenes, hoy)) {
    const centro = centros.find((c) => c.id === plan.centroId);
    if (!centro)
      throw new ErrorDeNegocio(`${NO_ENCONTRADO} (centro del plan ${plan.titulo})`);
    const equipo = equipoDeOrden(
      centro,
      activos.find((a) => a.id === plan.activoId),
    );
    creadas.push(
      await repoOrdenes.crear({
        ...ordenDePlan(plan, equipo, hoy),
        sucursalId: plan.sucursalId,
        folio: await siguienteFolioDeOrden(),
      }),
    );
  }
  return creadas;
}
