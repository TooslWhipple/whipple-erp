import { ETIQUETA_PARTIDA, repoProveedores, type PartidaObra } from "@/modulos/catalogos";
import {
  cancelarCuenta,
  crearCuentaPorPagar,
  type CuentaPorPagar,
} from "@/modulos/finanzas";
import { repoProyectos, type Proyecto } from "@/modulos/proyectos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import type { Repositorio } from "@/nucleo/datos/repositorio";
import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { formatFecha } from "@/nucleo/formato";
import { ErrorDeNegocio, type Entidad } from "@/nucleo/tipos";

import {
  erroresEstimacion,
  estimacionSinErrores,
  firmarEstimacion,
  folioCuentaDeEstimacion,
  resolverEstimacion,
  type EntradaEstimacion,
} from "../dominio/estimaciones";
import {
  conCatalogo,
  conInvitaciones,
  conLicitacionAdjudicada,
  conProveedorDescartado,
  conRespuesta,
  conRondaCerrada,
  conRondaRegistrada,
  contratoDeAdjudicacion,
  errorAdjudicacion,
  errorCierreRonda,
  errorDescarte,
  errorFechasContrato,
  errorInvitaciones,
  erroresCatalogo,
  erroresRespuesta,
  erroresRonda,
  invitadoARondaAbierta,
  pendientesDeInvitar,
  tieneCatalogo,
  type CapturaRespuesta,
  type EntradaRonda,
  type FechasContrato,
} from "../dominio/licitacion";
import {
  errorComentarioRechazo,
  erroresCorte,
  firmarCorte,
  resolverCorte,
  siguienteFolioObra,
  type EntradaCorte,
} from "../dominio/obra";
import type {
  CanalInvitacion,
  ConceptoLicitacion,
  ContratoObra,
  CorteSemanal,
  EstimacionObra,
  Licitacion,
  PrecioConcepto,
} from "../dominio/tipos";
import {
  repoContratosObra,
  repoCortes,
  repoCronograma,
  repoEstimaciones,
  repoLicitaciones,
} from "./repositorios";

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

/** Las operaciones con dos escrituras se rechazan de entrada con "Todas". */
function exigirSucursal(): void {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
}

async function obtener<T extends Entidad>(
  repo: Repositorio<T>,
  id: string,
  mensaje: string,
): Promise<T> {
  const fila = await repo.obtener(id);
  if (!fila) {
    throw new ErrorDeNegocio(mensaje);
  }
  return fila;
}

const obtenerContrato = (id: string) =>
  obtener(
    repoContratosObra,
    id,
    "No se encontró el contrato. Puede que sea de otra sucursal.",
  );
const obtenerCorte = (id: string) =>
  obtener(repoCortes, id, "No se encontró el corte. Puede que sea de otra sucursal.");
const obtenerEstimacion = (id: string) =>
  obtener(
    repoEstimaciones,
    id,
    "No se encontró la estimación. Puede que sea de otra sucursal.",
  );
const obtenerLicitacion = (id: string) =>
  obtener(
    repoLicitaciones,
    id,
    "No se encontró la licitación. Puede que sea de otra sucursal.",
  );

/** El primer mensaje de un conjunto de errores de captura, para lanzarlo tal cual. */
function primerError(
  ...mensajes: readonly (string | undefined | Record<string, string>)[]
): string | undefined {
  for (const mensaje of mensajes) {
    if (typeof mensaje === "string") return mensaje;
    if (mensaje) {
      const primero = Object.values(mensaje)[0];
      if (primero !== undefined) return primero;
    }
  }
  return undefined;
}

function lanzarSi(mensaje: string | undefined): void {
  if (mensaje !== undefined) {
    throw new ErrorDeNegocio(mensaje);
  }
}

async function cortesDeContrato(contratoId: string): Promise<CorteSemanal[]> {
  return (await repoCortes.listarTodas()).filter((c) => c.contratoObraId === contratoId);
}

async function estimacionesDeContrato(contratoId: string): Promise<EstimacionObra[]> {
  return (await repoEstimaciones.listarTodas()).filter(
    (e) => e.contratoObraId === contratoId,
  );
}

/* ------------------------------------------------------------------ cortes */

/** Captura y firma un corte semanal (el residente). */
export async function registrarCorte(entrada: EntradaCorte): Promise<CorteSemanal> {
  const contrato = await obtenerContrato(entrada.contratoObraId);
  const errores = erroresCorte(contrato, await cortesDeContrato(contrato.id), entrada);
  lanzarSi(primerError(errores.semana, errores.general, errores.volumenes));
  const { usuarioId, hoy } = contextoDatos();
  return repoCortes.crear(firmarCorte(entrada, usuarioId, hoy));
}

async function resolverCorteEnRepo(
  id: string,
  resolucion: "VALIDADO_PMO" | "RECHAZADO",
  comentario?: string,
): Promise<CorteSemanal> {
  const corte = await obtenerCorte(id);
  if (corte.estado !== "FIRMADO_SUPERVISOR") {
    throw new ErrorDeNegocio("Este corte ya se resolvió.");
  }
  const { usuarioId, hoy } = contextoDatos();
  const resuelto = resolverCorte(corte, resolucion, usuarioId, hoy, comentario);
  const guardado = await repoCortes.actualizar(id, {
    estado: resuelto.estado,
    validadoPor: resuelto.validadoPor,
    validadoEn: resuelto.validadoEn,
    ...(resuelto.comentario ? { comentario: resuelto.comentario } : {}),
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoCortes.coleccion,
    etiqueta: "Cortes semanales",
    entidadId: id,
    descripcion: `Corte de la semana del ${formatFecha(corte.semana)} ${
      resolucion === "VALIDADO_PMO" ? "validado" : "rechazado"
    }`,
  });
  return guardado;
}

/** Valida un corte firmado: queda inmutable y cuenta para el avance. */
export function validarCorte(id: string): Promise<CorteSemanal> {
  return resolverCorteEnRepo(id, "VALIDADO_PMO");
}

/** Rechaza un corte firmado; exige el motivo. */
export async function rechazarCorte(
  id: string,
  comentario: string,
): Promise<CorteSemanal> {
  lanzarSi(errorComentarioRechazo(comentario));
  return resolverCorteEnRepo(id, "RECHAZADO", comentario);
}

/* ------------------------------------------------------------------ estimaciones */

/** Registra y firma una estimación (el residente) con el volumen validado por estimar. */
export async function registrarEstimacion(
  entrada: EntradaEstimacion,
): Promise<EstimacionObra> {
  const contrato = await obtenerContrato(entrada.contratoObraId);
  const { usuarioId, hoy } = contextoDatos();
  const estimaciones = await estimacionesDeContrato(contrato.id);
  const errores = erroresEstimacion(
    contrato,
    await cortesDeContrato(contrato.id),
    estimaciones,
    entrada,
    hoy,
  );
  if (!estimacionSinErrores(errores)) {
    lanzarSi(primerError(errores.general, errores.volumenes));
  }
  return repoEstimaciones.crear(
    firmarEstimacion(contrato, entrada, estimaciones, usuarioId, hoy),
  );
}

async function estimacionPorResolver(id: string): Promise<EstimacionObra> {
  const estimacion = await obtenerEstimacion(id);
  if (estimacion.estado !== "VALIDADA_SUPERVISOR") {
    throw new ErrorDeNegocio("Esta estimación ya se resolvió.");
  }
  return estimacion;
}

async function eventoEstimacion(
  estimacion: EstimacionObra,
  contrato: ContratoObra,
  accion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoEstimaciones.coleccion,
    etiqueta: "Estimaciones de obra",
    entidadId: estimacion.id,
    descripcion: `Estimación ${estimacion.numero} del contrato ${contrato.folio} ${accion}`,
  });
}

/**
 * Autoriza una estimación y crea su cuenta por pagar por el neto más IVA
 * (decisión 4). Si la cuenta no se puede crear, la estimación sigue sin
 * autorizar; si falla guardar la estimación, la cuenta creada se cancela.
 */
export async function autorizarEstimacion(
  id: string,
): Promise<{ estimacion: EstimacionObra; cuenta: CuentaPorPagar }> {
  exigirSucursal();
  const estimacion = await estimacionPorResolver(id);
  const contrato = await obtenerContrato(estimacion.contratoObraId);
  const { usuarioId, hoy } = contextoDatos();
  const autorizada = resolverEstimacion(estimacion, "AUTORIZADA_PMO", usuarioId, hoy);

  const numero = String(estimacion.numero).padStart(2, "0");
  const cuenta = await crearCuentaPorPagar({
    folio: folioCuentaDeEstimacion(contrato, estimacion),
    descripcion: `Estimación ${numero} del contrato ${contrato.folio}`,
    fechaEmision: hoy,
    subtotal: estimacion.importeNeto,
    iva: redondearCentavos(estimacion.importeNeto * TASA_IVA),
    origen: "ESTIMACION",
    origenId: estimacion.id,
    proveedorId: contrato.proveedorId,
    proyectoId: contrato.proyectoId,
    clasificacion: "MANO_DE_OBRA",
  });

  let guardada: EstimacionObra;
  try {
    guardada = await repoEstimaciones.actualizar(id, {
      estado: autorizada.estado,
      autorizadaPor: autorizada.autorizadaPor,
      resueltaEn: autorizada.resueltaEn,
      cuentaPorPagarId: cuenta.id,
    });
  } catch (error) {
    await cancelarCuenta("PAGAR", cuenta.id);
    throw error;
  }
  await eventoEstimacion(
    guardada,
    contrato,
    `autorizada; cuenta por pagar ${cuenta.folio}`,
  );
  return { estimacion: guardada, cuenta };
}

/** Rechaza una estimación por autorizar; exige el motivo. */
export async function rechazarEstimacion(
  id: string,
  comentario: string,
): Promise<EstimacionObra> {
  lanzarSi(errorComentarioRechazo(comentario));
  const estimacion = await estimacionPorResolver(id);
  const contrato = await obtenerContrato(estimacion.contratoObraId);
  const { usuarioId, hoy } = contextoDatos();
  const rechazada = resolverEstimacion(
    estimacion,
    "RECHAZADA",
    usuarioId,
    hoy,
    comentario,
  );
  const guardada = await repoEstimaciones.actualizar(id, {
    estado: rechazada.estado,
    autorizadaPor: rechazada.autorizadaPor,
    resueltaEn: rechazada.resueltaEn,
    comentario: rechazada.comentario,
  });
  await eventoEstimacion(guardada, contrato, "rechazada");
  return guardada;
}

/**
 * Cancela la autorización de una estimación (decisión 16): cancela su cuenta
 * por pagar, que no debe tener pagos, y deja la estimación rechazada con el motivo.
 */
export async function cancelarAutorizacion(
  id: string,
  motivo: string,
): Promise<EstimacionObra> {
  exigirSucursal();
  lanzarSi(errorComentarioRechazo(motivo));
  const estimacion = await obtenerEstimacion(id);
  if (estimacion.estado !== "AUTORIZADA_PMO") {
    throw new ErrorDeNegocio(
      "Solo se cancela la autorización de una estimación autorizada.",
    );
  }
  if (!estimacion.cuentaPorPagarId) {
    throw new ErrorDeNegocio(
      "Esta estimación no tiene cuenta por pagar ligada (histórico); no se puede cancelar.",
    );
  }
  const contrato = await obtenerContrato(estimacion.contratoObraId);
  await cancelarCuenta("PAGAR", estimacion.cuentaPorPagarId);
  const { usuarioId, hoy } = contextoDatos();
  const guardada = await repoEstimaciones.actualizar(id, {
    estado: "RECHAZADA",
    autorizadaPor: usuarioId,
    resueltaEn: hoy,
    comentario: motivo.trim(),
  });
  await eventoEstimacion(guardada, contrato, "con autorización cancelada");
  return guardada;
}

/* ------------------------------------------------------------------ licitaciones */

export interface EntradaLicitacion {
  proyectoId: string;
  partida: PartidaObra;
  presupuestoBase: number;
  invitados: readonly string[];
}

async function eventoLicitacion(
  licitacion: Licitacion,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoLicitaciones.coleccion,
    etiqueta: "Licitaciones",
    entidadId: licitacion.id,
    descripcion: `${licitacion.folio}: ${descripcion}`,
  });
}

async function proyectoDe(id: string): Promise<Proyecto> {
  return obtener(
    repoProyectos,
    id,
    "No se encontró el proyecto. Puede que sea de otra sucursal.",
  );
}

/** Abre una licitación de una partida con su folio `LIC-<clave del proyecto>-NN`. */
export async function crearLicitacion(entrada: EntradaLicitacion): Promise<Licitacion> {
  const proyecto = await proyectoDe(entrada.proyectoId);
  if (!Number.isFinite(entrada.presupuestoBase) || entrada.presupuestoBase <= 0) {
    throw new ErrorDeNegocio("Captura un presupuesto base mayor a cero.");
  }
  const invitados = [...new Set(entrada.invitados)];
  if (invitados.length === 0) {
    throw new ErrorDeNegocio("Elige al menos un contratista para invitar.");
  }
  const folio = siguienteFolioObra(
    "LIC",
    proyecto.clave,
    (await repoLicitaciones.listarTodas()).map((l) => l.folio),
  );
  return repoLicitaciones.crear({
    folio,
    proyectoId: proyecto.id,
    partida: entrada.partida,
    presupuestoBase: redondearCentavos(entrada.presupuestoBase),
    invitados,
    descartados: [],
    rondas: [],
    estado: "EN_CURSO",
    conceptos: [],
    invitaciones: [],
  });
}

/** Define (o reemplaza) el catálogo de conceptos mientras no haya precios. */
export async function definirCatalogo(
  id: string,
  conceptos: readonly ConceptoLicitacion[],
): Promise<Licitacion> {
  const licitacion = await obtenerLicitacion(id);
  const errores = erroresCatalogo(licitacion, conceptos);
  lanzarSi(primerError(errores.general, errores.conceptos));
  const nueva = conCatalogo(licitacion, conceptos);
  return repoLicitaciones.actualizar(id, { conceptos: nueva.conceptos });
}

/** Envía (de forma simulada) el catálogo; sin ronda abierta, abre la siguiente. */
export async function enviarInvitaciones(
  id: string,
  proveedorIds: readonly string[],
  canal: CanalInvitacion,
): Promise<Licitacion> {
  const licitacion = await obtenerLicitacion(id);
  lanzarSi(errorInvitaciones(licitacion));
  const pendientes = new Set(pendientesDeInvitar(licitacion));
  if (!proveedorIds.some((p) => pendientes.has(p))) {
    throw new ErrorDeNegocio(
      "Elige al menos un contratista que aún no tenga su invitación.",
    );
  }
  const { hoy, ahora } = contextoDatos();
  const nueva = conInvitaciones(
    licitacion,
    proveedorIds,
    canal,
    hoy,
    ahora.slice(11, 16),
  );
  const guardada = await repoLicitaciones.actualizar(id, {
    invitaciones: nueva.invitaciones,
    rondas: nueva.rondas,
  });
  await eventoLicitacion(guardada, "invitaciones enviadas");
  return guardada;
}

/** Registra una ronda por monto (licitaciones sin catálogo). */
export async function registrarRonda(
  id: string,
  entrada: EntradaRonda,
): Promise<Licitacion> {
  const licitacion = await obtenerLicitacion(id);
  const errores = erroresRonda(licitacion, entrada);
  lanzarSi(primerError(errores.general, errores.montos));
  const nueva = conRondaRegistrada(licitacion, entrada, contextoDatos().hoy);
  const guardada = await repoLicitaciones.actualizar(id, { rondas: nueva.rondas });
  await eventoLicitacion(guardada, `ronda ${nueva.rondas.length} registrada`);
  return guardada;
}

/**
 * Guarda la respuesta de un contratista en la ronda abierta. Desde el portal
 * (`CONTRATISTA`) además exige que tenga su invitación a esa ronda.
 */
export async function responderLicitacion(
  id: string,
  proveedorId: string,
  precios: readonly PrecioConcepto[],
  capturadaPor: CapturaRespuesta,
): Promise<Licitacion> {
  const licitacion = await obtenerLicitacion(id);
  if (capturadaPor === "CONTRATISTA" && !invitadoARondaAbierta(licitacion, proveedorId)) {
    throw new ErrorDeNegocio(
      "No tienes invitación a la ronda abierta de esta licitación.",
    );
  }
  const errores = erroresRespuesta(licitacion, proveedorId, precios);
  lanzarSi(primerError(errores.general, errores.precios));
  const nueva = conRespuesta(
    licitacion,
    proveedorId,
    precios,
    capturadaPor,
    contextoDatos().hoy,
  );
  return repoLicitaciones.actualizar(id, { rondas: nueva.rondas });
}

/** Cierra la ronda abierta; exige al menos una respuesta. */
export async function cerrarRonda(id: string): Promise<Licitacion> {
  const licitacion = await obtenerLicitacion(id);
  lanzarSi(errorCierreRonda(licitacion));
  const nueva = conRondaCerrada(licitacion);
  const guardada = await repoLicitaciones.actualizar(id, { rondas: nueva.rondas });
  await eventoLicitacion(guardada, `ronda ${nueva.rondas.length} cerrada`);
  return guardada;
}

/** Saca a un contratista de la competencia con el motivo. */
export async function descartarProveedor(
  id: string,
  proveedorId: string,
  motivo: string,
): Promise<Licitacion> {
  const licitacion = await obtenerLicitacion(id);
  lanzarSi(errorDescarte(licitacion, proveedorId, motivo));
  const nueva = conProveedorDescartado(licitacion, proveedorId, motivo);
  const guardada = await repoLicitaciones.actualizar(id, {
    descartados: nueva.descartados,
  });
  await eventoLicitacion(guardada, "contratista descartado");
  return guardada;
}

export interface EntradaAdjudicacion {
  ganadorId: string;
  motivo: string;
  /** Obligatorias si la licitación tiene catálogo: nace un contrato con esas fechas. */
  fechas?: FechasContrato;
}

/**
 * Adjudica la licitación. Con catálogo, crea el contrato `CO-<clave>-NN` con
 * los precios del ganador y su actividad en el cronograma; si falla crear la
 * actividad o guardar la licitación, se elimina lo que se haya creado.
 */
export async function adjudicarLicitacion(
  id: string,
  entrada: EntradaAdjudicacion,
): Promise<{ licitacion: Licitacion; contrato?: ContratoObra }> {
  exigirSucursal();
  const licitacion = await obtenerLicitacion(id);
  lanzarSi(errorAdjudicacion(licitacion, entrada.ganadorId, entrada.motivo));
  const { usuarioId, hoy } = contextoDatos();
  const adjudicada = conLicitacionAdjudicada(
    licitacion,
    entrada.ganadorId,
    entrada.motivo,
    usuarioId,
    hoy,
  );
  const cambios = {
    estado: adjudicada.estado,
    ganadorId: adjudicada.ganadorId,
    montoAdjudicado: adjudicada.montoAdjudicado,
    motivoSeleccion: adjudicada.motivoSeleccion,
    adjudicadaPor: adjudicada.adjudicadaPor,
    adjudicadaEn: adjudicada.adjudicadaEn,
  };

  if (!tieneCatalogo(licitacion)) {
    const guardada = await repoLicitaciones.actualizar(id, cambios);
    await eventoLicitacion(guardada, "adjudicada");
    return { licitacion: guardada };
  }

  const fechas = entrada.fechas ?? { inicioPlan: "", finPlan: "" };
  lanzarSi(errorFechasContrato(fechas, hoy));
  const proveedor = await obtener(
    repoProveedores,
    entrada.ganadorId,
    "No se encontró el contratista ganador.",
  );
  const proyecto = await proyectoDe(licitacion.proyectoId);
  const datos = contratoDeAdjudicacion(
    licitacion,
    proveedor,
    proyecto,
    await repoContratosObra.listarTodas(),
    fechas,
  );
  if (!datos) {
    throw new ErrorDeNegocio(
      "El ganador debe tener precio para cada concepto en la última ronda.",
    );
  }
  const contrato = await repoContratosObra.crear(datos);
  let actividadId: string | undefined;
  let guardada: Licitacion;
  try {
    const actividad = await repoCronograma.crear({
      proyectoId: contrato.proyectoId,
      fase: "CONSTRUCCION",
      titulo: `${ETIQUETA_PARTIDA[contrato.partida]} · ${contrato.folio}`,
      inicioPlan: contrato.inicioPlan,
      finPlan: contrato.finPlan,
      contratoObraId: contrato.id,
    });
    actividadId = actividad.id;
    guardada = await repoLicitaciones.actualizar(id, {
      ...cambios,
      contratoObraId: contrato.id,
    });
  } catch (error) {
    await deshacerAdjudicacion(contrato.id, actividadId);
    throw error;
  }
  await eventoLicitacion(guardada, `adjudicada; nace el contrato ${contrato.folio}`);
  return { licitacion: guardada, contrato };
}

/**
 * Borra lo que alcanzó a crear una adjudicación fallida: la actividad, si
 * llegó a crearse, y siempre el contrato. Cada borrado se intenta aunque el
 * otro falle, para que el error que se relanza sea el de la adjudicación.
 */
async function deshacerAdjudicacion(
  contratoId: string,
  actividadId: string | undefined,
): Promise<void> {
  await Promise.allSettled([
    ...(actividadId === undefined ? [] : [repoCronograma.eliminar(actividadId)]),
    repoContratosObra.eliminar(contratoId),
  ]);
}
