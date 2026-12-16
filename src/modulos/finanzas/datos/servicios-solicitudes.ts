import { repoClientes, rfcEnUso, type Cliente } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMoneda } from "@/nucleo/formato";
import { normalizarRfc, tipoPersonaDeRfc } from "@/nucleo/rfc";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import type { LineaDeCredito } from "../dominio/credito";
import {
  errorDeMontoAprobado,
  faltantesParaEnviar,
  lineaSugerida,
  motivoParaNoAceptar,
  plazoSugerido,
  simularValidacion,
  transicionValida,
  type SolicitudDeCredito,
  type TipoSolicitud,
} from "../dominio/solicitudes-credito";
import { repoLineasDeCredito, repoSolicitudesDeCredito } from "./repositorios-credito";

/*
 * Solicitudes y líneas de crédito (decisiones 14 a 16 del sub-plan 09 del
 * catálogo 88). Aceptar una solicitud fija la línea del cliente (y lo da de
 * alta si es nuevo) y deja su `diasCredito` en el plazo aprobado, para que
 * el candado de ventas lo vea.
 */

const PLAZO_MAXIMO = 180;

/* ------------------------------------------------------------- solicitudes */

export interface EntradaSolicitud {
  /** Sin id es una solicitud nueva. */
  id?: string;
  tipo: TipoSolicitud;
  nombre: string;
  rfc: string;
  telefono?: string;
  correo?: string;
  domicilio?: string;
  ventasMensuales: number;
  /** Solo en una ampliación. */
  clienteId?: string;
}

async function solicitudDe(id: string): Promise<SolicitudDeCredito> {
  const solicitud = await repoSolicitudesDeCredito.obtener(id);
  if (!solicitud) {
    throw new ErrorDeNegocio(
      "No se encontró la solicitud de crédito. Puede que sea de otra sucursal.",
    );
  }
  return solicitud;
}

async function clienteDe(id: string): Promise<Cliente> {
  const cliente = await repoClientes.obtener(id);
  if (!cliente) {
    throw new ErrorDeNegocio("No se encontró el cliente de la solicitud.");
  }
  return cliente;
}

function texto(valor: string | undefined): string | undefined {
  return valor?.trim() || undefined;
}

async function registrarCambio(solicitud: SolicitudDeCredito, descripcion: string) {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSolicitudesDeCredito.coleccion,
    etiqueta: "Solicitudes de crédito",
    entidadId: solicitud.id,
    descripcion: `Solicitud ${solicitud.folio} ${descripcion}`,
  });
}

/** Crea un borrador (folio `SC-AAAA-NNNN`) o edita uno; una ampliación exige un cliente existente. */
export async function guardarSolicitud(
  entrada: EntradaSolicitud,
): Promise<SolicitudDeCredito> {
  const nombre = entrada.nombre.trim();
  if (!nombre) {
    throw new ErrorDeNegocio("Escribe el nombre del solicitante.");
  }
  if (!Number.isFinite(entrada.ventasMensuales) || entrada.ventasMensuales < 0) {
    throw new ErrorDeNegocio("Las ventas mensuales estimadas no pueden ser negativas.");
  }
  if (entrada.tipo === "AMPLIACION") {
    if (!entrada.clienteId) {
      throw new ErrorDeNegocio("Elige el cliente de la ampliación.");
    }
    await clienteDe(entrada.clienteId);
  }
  const datos = {
    tipo: entrada.tipo,
    nombre,
    rfc: normalizarRfc(entrada.rfc),
    telefono: texto(entrada.telefono),
    correo: texto(entrada.correo),
    domicilio: texto(entrada.domicilio),
    ventasMensuales: entrada.ventasMensuales,
    clienteId: entrada.tipo === "AMPLIACION" ? entrada.clienteId : undefined,
  };
  if (entrada.id === undefined) {
    const folio = siguienteFolio(
      "SC",
      (await repoSolicitudesDeCredito.listarTodas()).map((s) => s.folio),
      anioDe(contextoDatos().hoy),
    );
    return repoSolicitudesDeCredito.crear({ ...datos, folio, estado: "BORRADOR" });
  }
  const actual = await solicitudDe(entrada.id);
  if (actual.estado !== "BORRADOR") {
    throw new ErrorDeNegocio("Solo se edita una solicitud en borrador.");
  }
  return repoSolicitudesDeCredito.actualizar(actual.id, datos);
}

/**
 * Envía un borrador a revisión: exige los datos completos, corre la
 * validación simulada y guarda la línea y el plazo sugeridos.
 */
export async function enviarARevision(id: string): Promise<SolicitudDeCredito> {
  const solicitud = await solicitudDe(id);
  if (!transicionValida(solicitud.estado, "PENDIENTE")) {
    throw new ErrorDeNegocio("Solo se envía a revisión una solicitud en borrador.");
  }
  const faltantes = faltantesParaEnviar(solicitud);
  if (faltantes.length > 0) {
    throw new ErrorDeNegocio(`Para enviarla falta: ${faltantes.join(", ")}.`);
  }
  const validacion = simularValidacion(solicitud.rfc);
  const enviada = await repoSolicitudesDeCredito.actualizar(id, {
    estado: "PENDIENTE",
    validacion,
    lineaSugerida: lineaSugerida(validacion.score, solicitud.ventasMensuales),
    plazoSugerido: plazoSugerido(validacion.score),
    enviadaEn: contextoDatos().ahora,
  });
  await registrarCambio(enviada, "enviada a revisión");
  return enviada;
}

/** Da de alta al cliente de una solicitud nueva, con RFC único. */
async function altaDeCliente(
  solicitud: SolicitudDeCredito,
  plazoDias: number,
): Promise<Cliente> {
  const padron = await repoClientes.listarTodas();
  if (rfcEnUso(solicitud.rfc, padron)) {
    throw new ErrorDeNegocio(
      `Ya hay un cliente con el RFC ${solicitud.rfc}: captura la solicitud como ampliación.`,
    );
  }
  return repoClientes.crear({
    nombre: solicitud.nombre,
    rfc: solicitud.rfc,
    tipoPersona: tipoPersonaDeRfc(solicitud.rfc),
    ...(solicitud.correo ? { correo: solicitud.correo } : {}),
    ...(solicitud.telefono ? { telefono: solicitud.telefono } : {}),
    diasCredito: plazoDias,
    activo: true,
    notas: `Alta por la solicitud de crédito ${solicitud.folio}.`,
  });
}

/**
 * Acepta una solicitud pendiente con el monto aprobado: una ampliación fija
 * la línea del cliente; una de cliente nuevo lo da de alta y luego crea su
 * línea. El `diasCredito` del cliente pasa al plazo sugerido.
 */
export async function aceptarSolicitud(
  id: string,
  montoAprobado: number,
): Promise<SolicitudDeCredito> {
  const solicitud = await solicitudDe(id);
  const motivo = motivoParaNoAceptar(solicitud);
  if (motivo) {
    throw new ErrorDeNegocio(motivo);
  }
  const error = errorDeMontoAprobado(montoAprobado);
  if (error) {
    throw new ErrorDeNegocio(error);
  }
  const plazoDias = solicitud.plazoSugerido ?? 0;
  const cliente =
    solicitud.tipo === "AMPLIACION" && solicitud.clienteId
      ? await clienteDe(solicitud.clienteId)
      : await altaDeCliente(solicitud, plazoDias);
  const linea = await fijarLinea({
    clienteId: cliente.id,
    limite: montoAprobado,
    plazoDias,
    solicitudId: solicitud.id,
  });
  const aceptada = await repoSolicitudesDeCredito.actualizar(id, {
    estado: "ACEPTADA",
    montoAprobado,
    clienteId: cliente.id,
    lineaId: linea.id,
    resueltaEn: contextoDatos().ahora,
  });
  await registrarCambio(aceptada, `aceptada por ${formatMoneda(montoAprobado)}`);
  return aceptada;
}

/** Rechaza una solicitud pendiente; el motivo es obligatorio. */
export async function rechazarSolicitud(
  id: string,
  motivo: string,
): Promise<SolicitudDeCredito> {
  const solicitud = await solicitudDe(id);
  if (!transicionValida(solicitud.estado, "RECHAZADA")) {
    throw new ErrorDeNegocio("Solo se rechaza una solicitud pendiente de revisión.");
  }
  const limpio = motivo.trim();
  if (!limpio) {
    throw new ErrorDeNegocio("Escribe el motivo del rechazo.");
  }
  const rechazada = await repoSolicitudesDeCredito.actualizar(id, {
    estado: "RECHAZADA",
    motivoRechazo: limpio,
    resueltaEn: contextoDatos().ahora,
  });
  await registrarCambio(rechazada, "rechazada");
  return rechazada;
}

/** Descarta un borrador: una solicitud enviada ya no se cancela, se resuelve. */
export async function cancelarSolicitud(id: string): Promise<void> {
  const solicitud = await solicitudDe(id);
  if (solicitud.estado !== "BORRADOR") {
    throw new ErrorDeNegocio(
      "Solo se cancela una solicitud en borrador; una enviada se acepta o se rechaza.",
    );
  }
  await repoSolicitudesDeCredito.eliminar(id);
}

/* ----------------------------------------------------------------- líneas */

export interface EntradaLinea {
  clienteId: string;
  limite: number;
  plazoDias: number;
}

function validarLinea(entrada: EntradaLinea): void {
  if (!entrada.clienteId) {
    throw new ErrorDeNegocio("Elige el cliente de la línea.");
  }
  if (!Number.isFinite(entrada.limite) || entrada.limite <= 0) {
    throw new ErrorDeNegocio("El límite de la línea debe ser mayor que cero.");
  }
  if (
    !Number.isInteger(entrada.plazoDias) ||
    entrada.plazoDias < 1 ||
    entrada.plazoDias > PLAZO_MAXIMO
  ) {
    throw new ErrorDeNegocio(`El plazo va de 1 a ${PLAZO_MAXIMO} días.`);
  }
}

/** Crea o actualiza la línea del cliente (una por cliente) y alinea su `diasCredito` al plazo. */
async function fijarLinea(
  entrada: EntradaLinea & { solicitudId?: string },
): Promise<LineaDeCredito> {
  const hoy: FechaISO = contextoDatos().hoy;
  const existente = (await repoLineasDeCredito.listarTodas()).find(
    (linea) => linea.clienteId === entrada.clienteId,
  );
  const cambios = {
    limite: entrada.limite,
    plazoDias: entrada.plazoDias,
    ...(entrada.solicitudId ? { solicitudId: entrada.solicitudId } : {}),
  };
  const linea = existente
    ? await repoLineasDeCredito.actualizar(existente.id, cambios)
    : await repoLineasDeCredito.crear({
        ...cambios,
        clienteId: entrada.clienteId,
        estado: "ACTIVA",
        vigenteDesde: hoy,
      });
  await repoClientes.actualizar(entrada.clienteId, { diasCredito: entrada.plazoDias });
  return linea;
}

/** Alta o cambio de límite y plazo de la línea de un cliente. */
export async function guardarLinea(entrada: EntradaLinea): Promise<LineaDeCredito> {
  validarLinea(entrada);
  await clienteDe(entrada.clienteId);
  return fijarLinea(entrada);
}

async function lineaDe(id: string): Promise<LineaDeCredito> {
  const linea = await repoLineasDeCredito.obtener(id);
  if (!linea) {
    throw new ErrorDeNegocio("No se encontró la línea de crédito.");
  }
  return linea;
}

/** Suspende una línea activa: su límite efectivo queda en cero. */
export async function suspenderLinea(id: string): Promise<LineaDeCredito> {
  const linea = await lineaDe(id);
  if (linea.estado === "SUSPENDIDA") {
    throw new ErrorDeNegocio("La línea ya está suspendida.");
  }
  return repoLineasDeCredito.actualizar(id, { estado: "SUSPENDIDA" });
}

/** Reactiva una línea suspendida. */
export async function reactivarLinea(id: string): Promise<LineaDeCredito> {
  const linea = await lineaDe(id);
  if (linea.estado === "ACTIVA") {
    throw new ErrorDeNegocio("La línea ya está activa.");
  }
  return repoLineasDeCredito.actualizar(id, { estado: "ACTIVA" });
}
