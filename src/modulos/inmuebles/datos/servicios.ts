import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos, USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { contratoVigenteDe } from "../dominio/ocupacion";
import {
  MOTIVO_REPRICING_LIBERAR,
  describirIncremento,
  errorDeRegla,
  heredarRegla,
  localesPorActualizar,
  proponerCambio,
  repricingAlLiberar,
  variacionPct,
  type PasoRepricing,
  type PropuestaCambio,
} from "../dominio/precios";
import { META_CUMPLIMIENTO_MAXIMA, META_CUMPLIMIENTO_MINIMA } from "../dominio/rentas";
import type {
  CambioDePrecio,
  ContratoRenta,
  Giro,
  Local,
  Plaza,
  RegistroPrecio,
  ReglaActualizacion,
} from "../dominio/tipos";
import {
  repoCambiosDePrecio,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "./repositorios";

/** Comentario de los cambios pendientes que una liberación deja obsoletos. */
export const COMENTARIO_LIBERACION =
  "Obsoleto: el local se liberó y se le aplicó el repricing de los años rentados.";

const NO_ENCONTRADO = "No se encontró el registro. Puede que alguien lo haya eliminado.";

async function localDe(id: string): Promise<Local> {
  const local = await repoLocales.obtener(id);
  if (!local) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (local)`);
  return local;
}

async function plazaDe(id: string): Promise<Plaza> {
  const plaza = await repoPlazas.obtener(id);
  if (!plaza) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (plaza)`);
  return plaza;
}

async function contratosDelLocal(localId: string): Promise<ContratoRenta[]> {
  return (await repoContratos.listarTodas()).filter((c) => c.localId === localId);
}

function exigirImporte(valor: number, que: string): void {
  if (!Number.isFinite(valor) || valor <= 0) {
    throw new ErrorDeNegocio(`${que} debe ser mayor que cero.`);
  }
}

function exigirRegla(regla: ReglaActualizacion): void {
  const error = errorDeRegla(regla);
  if (error) throw new ErrorDeNegocio(error);
}

/* ------------------------------------------------------------------ Locales */

/** Lo único que cambia la edición de un local con `inmuebles.plazas.editar` (decisión 7). */
export interface CambiosLocal {
  areaM2: number;
  rentaPlaneada: number;
  ancla: boolean;
  giro?: Giro;
  nombreComercial?: string;
}

export async function editarLocal(id: string, cambios: CambiosLocal): Promise<Local> {
  const local = await localDe(id);
  exigirImporte(cambios.areaM2, "El área");
  exigirImporte(cambios.rentaPlaneada, "La renta planeada");
  const nombreComercial = cambios.nombreComercial?.trim() || undefined;
  if (nombreComercial && local.estatus !== "OCUPADO") {
    throw new ErrorDeNegocio("Solo un local rentado lleva nombre comercial.");
  }
  return repoLocales.actualizar(id, {
    areaM2: cambios.areaM2,
    rentaPlaneada: cambios.rentaPlaneada,
    ancla: cambios.ancla,
    giro: cambios.giro,
    nombreComercial,
  });
}

/** Cambia el precio de lista; nunca queda bajo el mínimo. */
export async function cambiarPrecioLista(id: string, precio: number): Promise<Local> {
  const local = await localDe(id);
  exigirImporte(precio, "El precio de lista");
  if (precio < local.precioMinimo) {
    throw new ErrorDeNegocio(
      `La lista no puede quedar bajo el mínimo de ${formatMoneda(local.precioMinimo)}.`,
    );
  }
  if (precio === local.precioVigente) {
    throw new ErrorDeNegocio("Es el mismo precio de lista que ya tiene el local.");
  }
  const registro: RegistroPrecio = {
    fecha: contextoDatos().hoy,
    precio,
    motivo: "Cambio de precio de lista",
    concepto: "LISTA",
  };
  return repoLocales.actualizar(id, {
    precioVigente: precio,
    historial: [...local.historial, registro],
  });
}

/** Cambia el mínimo con su motivo; nunca queda arriba de la lista. */
export async function cambiarPrecioMinimo(
  id: string,
  minimo: number,
  motivo: string,
): Promise<Local> {
  const local = await localDe(id);
  exigirImporte(minimo, "El mínimo");
  const motivoLimpio = motivo.trim();
  if (!motivoLimpio) {
    throw new ErrorDeNegocio("Escribe el motivo del cambio de mínimo.");
  }
  if (minimo > local.precioVigente) {
    throw new ErrorDeNegocio(
      `El mínimo no puede ser mayor que el precio de lista de ${formatMoneda(local.precioVigente)}.`,
    );
  }
  if (minimo === local.precioMinimo) {
    throw new ErrorDeNegocio("Es el mismo mínimo que ya tiene el local.");
  }
  const registro: RegistroPrecio = {
    fecha: contextoDatos().hoy,
    precio: minimo,
    motivo: `Cambio de mínimo: ${motivoLimpio}`,
    concepto: "MINIMO",
  };
  return repoLocales.actualizar(id, {
    precioMinimo: minimo,
    historial: [...local.historial, registro],
  });
}

/** Le da al local una regla propia: pasa a `PERSONALIZADA`. */
export async function fijarReglaLocal(
  id: string,
  regla: ReglaActualizacion,
): Promise<Local> {
  await localDe(id);
  exigirRegla(regla);
  return repoLocales.actualizar(id, { regla, origenRegla: "PERSONALIZADA" });
}

/** El local vuelve a heredar la regla de su plaza, con su propio `cuando`. */
export async function volverAHeredar(id: string): Promise<Local> {
  const local = await localDe(id);
  if (local.origenRegla === "HEREDADA") {
    throw new ErrorDeNegocio(`El local ${local.codigo} ya hereda la regla de su plaza.`);
  }
  const plaza = await plazaDe(local.plazaId);
  return repoLocales.actualizar(id, {
    regla: heredarRegla(local.regla, plaza.reglaDefault),
    origenRegla: "HEREDADA",
  });
}

/* ------------------------------------------------------------------- Plazas */

/** Cambia la regla por omisión de la plaza y la reescribe en sus locales que la heredan. */
export async function fijarReglaPlaza(
  plazaId: string,
  regla: ReglaActualizacion,
): Promise<{ plaza: Plaza; localesActualizados: number }> {
  await plazaDe(plazaId);
  exigirRegla(regla);
  const plaza = await repoPlazas.actualizar(plazaId, { reglaDefault: regla });
  const herederos = (await repoLocales.listar()).filter(
    (l) => l.plazaId === plazaId && l.origenRegla === "HEREDADA",
  );
  for (const local of herederos) {
    await repoLocales.actualizar(local.id, { regla: heredarRegla(local.regla, regla) });
  }
  return { plaza, localesActualizados: herederos.length };
}

/** Meta de cumplimiento de la plaza, entre 50 y 120. */
export async function fijarMetaPlaza(plazaId: string, meta: number): Promise<Plaza> {
  await plazaDe(plazaId);
  if (
    !Number.isFinite(meta) ||
    meta < META_CUMPLIMIENTO_MINIMA ||
    meta > META_CUMPLIMIENTO_MAXIMA
  ) {
    throw new ErrorDeNegocio(
      `La meta de cumplimiento va de ${META_CUMPLIMIENTO_MINIMA}% a ${META_CUMPLIMIENTO_MAXIMA}%.`,
    );
  }
  return repoPlazas.actualizar(plazaId, { metaCumplimientoPct: meta });
}

/* --------------------------------------------------------------- Liberación */

function registrosDeRepricing(
  paso: PasoRepricing,
  fecha: FechaISO,
  regla: ReglaActualizacion,
): RegistroPrecio[] {
  const motivo = `${MOTIVO_REPRICING_LIBERAR}: ${paso.anio} (${describirIncremento(regla)})`;
  return [
    { fecha, precio: paso.precio, motivo, concepto: "LISTA" },
    { fecha, precio: paso.minimo, motivo, concepto: "MINIMO" },
  ];
}

export interface ResultadoLiberacion {
  local: Local;
  contrato: ContratoRenta;
  pasos: PasoRepricing[];
}

/**
 * Libera un local rentado (decisión 8): termina su contrato vigente, lo deja
 * disponible sin arrendatario ni nombre comercial y le aplica de golpe el
 * repricing de los años rentados, cada uno como un cambio `LIBERACION`
 * aprobado. Los cambios pendientes del local quedan rechazados por obsoletos.
 */
export async function liberarLocal(id: string): Promise<ResultadoLiberacion> {
  const local = await localDe(id);
  if (local.estatus !== "OCUPADO") {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} no está rentado: no hay qué liberar.`,
    );
  }
  const { hoy, usuarioId } = contextoDatos();
  const vigente = contratoVigenteDe(id, await contratosDelLocal(id), hoy);
  if (!vigente) {
    throw new ErrorDeNegocio(
      `El local ${local.codigo} no tiene un contrato vigente que terminar.`,
    );
  }
  const cambios = (await repoCambiosDePrecio.listarTodas()).filter(
    (c) => c.localId === id,
  );
  const repricing = repricingAlLiberar(local, cambios, hoy);

  for (const pendiente of cambios.filter((c) => c.estado === "PENDIENTE")) {
    await repoCambiosDePrecio.actualizar(pendiente.id, {
      estado: "RECHAZADO",
      comentario: COMENTARIO_LIBERACION,
      resueltoPor: usuarioId,
    });
    await registrarEvento({
      accion: "ESTADO",
      coleccion: repoCambiosDePrecio.coleccion,
      etiqueta: "Cambios de precio",
      entidadId: pendiente.id,
      descripcion: `Cambio de precio ${pendiente.anio} del local ${local.codigo} rechazado: ${COMENTARIO_LIBERACION}`,
    });
  }
  for (const paso of repricing.pasos) {
    await repoCambiosDePrecio.crear({
      sucursalId: local.sucursalId,
      localId: id,
      anio: paso.anio,
      precioActual: paso.precioAnterior,
      precioPropuesto: paso.precio,
      minimoActual: paso.minimoAnterior,
      minimoPropuesto: paso.minimo,
      variacionPct: variacionPct(paso.precioAnterior, paso.precio),
      origen: "LIBERACION",
      estado: "APROBADO",
      resueltoPor: usuarioId,
    });
  }
  const contrato = await repoContratos.actualizar(vigente.id, { estado: "TERMINADO" });
  const liberado = await repoLocales.actualizar(id, {
    estatus: "DISPONIBLE",
    libreDesde: hoy,
    clienteId: undefined,
    nombreComercial: undefined,
    precioVigente: repricing.precioFinal,
    precioMinimo: repricing.minimoFinal,
    historial: [
      ...local.historial,
      ...repricing.pasos.flatMap((paso) => registrosDeRepricing(paso, hoy, local.regla)),
    ],
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoContratos.coleccion,
    etiqueta: "Contratos de renta",
    entidadId: contrato.id,
    descripcion: `${contrato.folio} terminado al liberar el local ${local.codigo}`,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoLocales.coleccion,
    etiqueta: "Locales",
    entidadId: id,
    descripcion: `Local ${local.codigo} liberado con ${repricing.pasos.length} ${repricing.pasos.length === 1 ? "año" : "años"} de repricing`,
  });
  return { local: liberado, contrato, pasos: repricing.pasos };
}

/* --------------------------------------------------------- Cambios de precio */

type PreciosNuevos = Pick<PropuestaCambio, "precioPropuesto" | "minimoPropuesto">;

function registrosDeCambio(
  propuesta: PreciosNuevos,
  fecha: FechaISO,
  motivo: string,
): RegistroPrecio[] {
  return [
    { fecha, precio: propuesta.precioPropuesto, motivo, concepto: "LISTA" },
    { fecha, precio: propuesta.minimoPropuesto, motivo, concepto: "MINIMO" },
  ];
}

async function aplicarAlLocal(
  local: Local,
  propuesta: PreciosNuevos,
  motivo: string,
): Promise<Local> {
  return repoLocales.actualizar(local.id, {
    precioVigente: propuesta.precioPropuesto,
    precioMinimo: propuesta.minimoPropuesto,
    historial: [
      ...local.historial,
      ...registrosDeCambio(propuesta, contextoDatos().hoy, motivo),
    ],
  });
}

async function cambiosPendientes(ids: readonly string[]): Promise<CambioDePrecio[]> {
  if (ids.length === 0) {
    throw new ErrorDeNegocio("Elige al menos un cambio de precio.");
  }
  const cambios: CambioDePrecio[] = [];
  for (const id of ids) {
    const cambio = await repoCambiosDePrecio.obtener(id);
    if (!cambio) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (cambio de precio)`);
    if (cambio.estado !== "PENDIENTE") {
      throw new ErrorDeNegocio(
        `El cambio ${cambio.anio} de un local ya está resuelto; recarga la bandeja.`,
      );
    }
    cambios.push(cambio);
  }
  return cambios;
}

/**
 * Aprueba varios cambios a la vez (decisión 6): actualiza lista, mínimo e
 * historial de cada local. Valida todos antes de escribir: se rechaza si un
 * local tiene contrato vigente o si su lista o su mínimo ya no son los del
 * cambio (el cambio quedó obsoleto).
 */
export async function aprobarCambios(ids: readonly string[]): Promise<CambioDePrecio[]> {
  const cambios = await cambiosPendientes(ids);
  const { hoy, usuarioId } = contextoDatos();
  const contratos = await repoContratos.listarTodas();
  if (new Set(cambios.map((c) => c.localId)).size < cambios.length) {
    throw new ErrorDeNegocio("Aprueba un solo cambio por local a la vez.");
  }
  const porAprobar: { cambio: CambioDePrecio; local: Local }[] = [];
  for (const cambio of cambios) {
    const local = await localDe(cambio.localId);
    if (contratoVigenteDe(local.id, contratos, hoy)) {
      throw new ErrorDeNegocio(
        `El local ${local.codigo} tiene contrato vigente: su precio está congelado hasta liberarlo.`,
      );
    }
    if (
      local.precioVigente !== cambio.precioActual ||
      local.precioMinimo !== cambio.minimoActual
    ) {
      throw new ErrorDeNegocio(
        `El cambio del local ${local.codigo} quedó obsoleto: su lista o su mínimo cambiaron después de proponerlo. Recházalo.`,
      );
    }
    porAprobar.push({ cambio, local });
  }
  const aprobados: CambioDePrecio[] = [];
  for (const { cambio, local } of porAprobar) {
    await aplicarAlLocal(local, cambio, `Actualización ${cambio.anio} aprobada`);
    aprobados.push(
      await repoCambiosDePrecio.actualizar(cambio.id, {
        estado: "APROBADO",
        resueltoPor: usuarioId,
      }),
    );
    await registrarEvento({
      accion: "ESTADO",
      coleccion: repoCambiosDePrecio.coleccion,
      etiqueta: "Cambios de precio",
      entidadId: cambio.id,
      descripcion: `Cambio de precio ${cambio.anio} del local ${local.codigo} aprobado`,
    });
  }
  return aprobados;
}

/** Rechaza varios cambios a la vez; el comentario es obligatorio. */
export async function rechazarCambios(
  ids: readonly string[],
  comentario: string,
): Promise<CambioDePrecio[]> {
  const comentarioLimpio = comentario.trim();
  if (!comentarioLimpio) {
    throw new ErrorDeNegocio("Escribe por qué se rechazan los cambios.");
  }
  const cambios = await cambiosPendientes(ids);
  const { usuarioId } = contextoDatos();
  const rechazados: CambioDePrecio[] = [];
  for (const cambio of cambios) {
    rechazados.push(
      await repoCambiosDePrecio.actualizar(cambio.id, {
        estado: "RECHAZADO",
        comentario: comentarioLimpio,
        resueltoPor: usuarioId,
      }),
    );
    await registrarEvento({
      accion: "ESTADO",
      coleccion: repoCambiosDePrecio.coleccion,
      etiqueta: "Cambios de precio",
      entidadId: cambio.id,
      descripcion: `Cambio de precio ${cambio.anio} del local ${cambio.localId} rechazado: ${comentarioLimpio}`,
    });
  }
  return rechazados;
}

export interface ResultadoActualizacion {
  aplicados: number;
  pendientes: number;
}

/**
 * Actualización anual de los locales de la sucursal del contexto (decisión 5):
 * los que no tienen contrato vigente ni cambio del año de `fecha`. Con regla
 * automática aplica el cambio y lo deja aprobado por el sistema; con
 * semiautomática lo deja pendiente. Nunca aplica dos veces el mismo año.
 */
export async function ejecutarActualizacion(
  fecha: FechaISO,
): Promise<ResultadoActualizacion> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(
      "La actualización de precios corre por sucursal: elige una.",
    );
  }
  const [locales, contratos, cambios] = await Promise.all([
    repoLocales.listar(),
    repoContratos.listar(),
    repoCambiosDePrecio.listar(),
  ]);
  const anio = anioDe(fecha);
  const resultado: ResultadoActualizacion = { aplicados: 0, pendientes: 0 };
  for (const local of localesPorActualizar(locales, contratos, cambios, fecha)) {
    const propuesta = proponerCambio(local, anio);
    const automatico = local.regla.modo === "AUTOMATICO";
    await repoCambiosDePrecio.crear({
      ...propuesta,
      sucursalId: local.sucursalId,
      origen: "ANUAL",
      estado: automatico ? "APROBADO" : "PENDIENTE",
      ...(automatico ? { resueltoPor: USUARIO_SISTEMA } : {}),
    });
    if (automatico) {
      await aplicarAlLocal(
        local,
        propuesta,
        `Actualización ${anio} (${describirIncremento(local.regla)})`,
      );
      resultado.aplicados += 1;
    } else {
      resultado.pendientes += 1;
    }
  }
  return resultado;
}
