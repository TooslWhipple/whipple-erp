import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import {
  cancelarSolicitud,
  repoAutorizaciones,
  solicitarAutorizacion,
} from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { errorDeMovimientoDeCascos } from "../dominio/cascos";
import {
  PREFIJO_FOLIO_REPOSICION,
  autorizacionDeReposicion,
  errorDePartidas,
  errorParaOrdenar,
  solicitudDeAutorizacionReposicion,
} from "../dominio/reposicion";
import type {
  MovimientoDeCascos,
  PartidaDeReposicion,
  SentidoCasco,
  SolicitudDeReposicion,
  TipoDeCasco,
} from "../dominio/tipos";
import { repoAlmacenes, repoCascos, repoReposiciones } from "./repositorios";

/*
 * Servicios de reposición sugerida y de cascos (decisiones 12 y 14). No
 * consultan permisos (decisión 17): los aplican las pantallas. La regla de
 * autorización (quién no puede autorizar lo que pidió) es del núcleo.
 */

const MENSAJE_SIN_SUCURSAL = "Elige una sucursal: la solicitud se hace por sucursal.";
const ETIQUETA_REPOSICIONES = "Solicitudes de reposición";

function sucursalActiva(mensaje = MENSAJE_SIN_SUCURSAL): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) throw new ErrorDeNegocio(mensaje);
  return sucursalActivaId;
}

async function solicitudDe(id: string): Promise<SolicitudDeReposicion> {
  const solicitud = await repoReposiciones.obtener(id);
  if (!solicitud) {
    throw new ErrorDeNegocio(
      "No se encontró la solicitud de reposición. Puede que sea de otra sucursal.",
    );
  }
  return solicitud;
}

async function registrarEstadoReposicion(
  solicitud: SolicitudDeReposicion,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoReposiciones.coleccion,
    etiqueta: ETIQUETA_REPOSICIONES,
    entidadId: solicitud.id,
    descripcion: `${solicitud.folio}: ${descripcion}`,
  });
}

/* ------------------------------------------------------------------ reposición */

/**
 * Crea la solicitud de una orden de compra sugerida en el almacén elegido de
 * la sucursal activa y pide su autorización (un paso, decisión 12). Si la
 * autorización no se puede pedir, la solicitud se borra: no queda huérfana.
 */
export async function solicitarReposicion(datos: {
  almacenId: string;
  partidas: PartidaDeReposicion[];
  motivo: string;
}): Promise<SolicitudDeReposicion> {
  const sucursalId = sucursalActiva();
  const motivo = datos.motivo.trim();
  if (!motivo) throw new ErrorDeNegocio("Escribe el motivo de la solicitud.");
  const error = errorDePartidas(datos.partidas);
  if (error) throw new ErrorDeNegocio(error);
  const almacen = await repoAlmacenes.obtener(datos.almacenId);
  if (!almacen || almacen.sucursalId !== sucursalId) {
    throw new ErrorDeNegocio("Elige un almacén de esta sucursal.");
  }
  if (!almacen.activo) {
    throw new ErrorDeNegocio(`El almacén ${almacen.clave} está inactivo: elige otro.`);
  }
  const productos = await repoProductos.listarTodas();
  for (const partida of datos.partidas) {
    const producto = productos.find((p) => p.id === partida.productoId);
    if (!producto?.inventariable) {
      throw new ErrorDeNegocio(
        "Cada partida debe ser un producto inventariable del catálogo.",
      );
    }
  }
  const { hoy, usuarioId } = contextoDatos();
  const solicitud = await repoReposiciones.crear({
    folio: siguienteFolio(
      PREFIJO_FOLIO_REPOSICION,
      (await repoReposiciones.listarTodas()).map((s) => s.folio),
      anioDe(hoy),
    ),
    sucursalId,
    almacenId: almacen.id,
    fecha: hoy,
    partidas: datos.partidas.map((p) => ({ ...p })),
    solicitadaPor: usuarioId,
  });
  try {
    const autorizacion = await solicitarAutorizacion(
      solicitudDeAutorizacionReposicion(solicitud, motivo),
    );
    await registrarEstadoReposicion(
      solicitud,
      `enviada a autorizar (${autorizacion.folio})`,
    );
  } catch (error) {
    await repoReposiciones.eliminar(solicitud.id);
    throw error;
  }
  return solicitud;
}

/** Liga la orden de compra creada a una solicitud autorizada y sin orden: queda ordenada. */
export async function ligarOrdenDeReposicion(
  id: string,
  ordenId: string,
): Promise<SolicitudDeReposicion> {
  const solicitud = await solicitudDe(id);
  const error = errorParaOrdenar(solicitud, await repoAutorizaciones.listarTodas());
  if (error) throw new ErrorDeNegocio(error);
  const ligada = await repoReposiciones.actualizar(id, { ordenId });
  await registrarEstadoReposicion(ligada, `ordenada con la orden ${ordenId}`);
  return ligada;
}

/** Cancela una solicitud pendiente cancelando su autorización (solo quien la pidió). */
export async function cancelarReposicion(id: string): Promise<SolicitudDeReposicion> {
  const solicitud = await solicitudDe(id);
  const vigente = autorizacionDeReposicion(
    solicitud,
    await repoAutorizaciones.listarTodas(),
  );
  if (solicitud.ordenId || vigente?.estado !== "PENDIENTE") {
    throw new ErrorDeNegocio("Solo se cancela una solicitud pendiente de autorizar.");
  }
  await cancelarSolicitud(vigente.id);
  await registrarEstadoReposicion(solicitud, "cancelada");
  return solicitud;
}

/* ------------------------------------------------------------------ cascos */

/** Lo que se captura de un movimiento de cascos. */
export interface EntradaCascos {
  clienteId: string;
  tipo: TipoDeCasco;
  sentido: SentidoCasco;
  cantidad: number;
  fecha: FechaISO;
  referencia: string;
}

/**
 * Registra la entrega o devolución de cascos de un cliente en la sucursal
 * activa; una devolución no puede rebasar lo que el cliente debe (decisión 14).
 */
export async function registrarMovimientoDeCascos(
  entrada: EntradaCascos,
): Promise<MovimientoDeCascos> {
  const sucursalId = sucursalActiva(
    "Elige una sucursal: los cascos se llevan por sucursal.",
  );
  const { hoy, usuarioId } = contextoDatos();
  const cliente = await repoClientes.obtener(entrada.clienteId);
  if (!cliente) throw new ErrorDeNegocio("No se encontró el cliente.");
  if (!entrada.fecha || entrada.fecha > hoy) {
    throw new ErrorDeNegocio("La fecha del movimiento no puede ser posterior a hoy.");
  }
  const referencia = entrada.referencia.trim();
  if (!referencia)
    throw new ErrorDeNegocio("Escribe la referencia: pedido, nota o ticket.");
  const error = errorDeMovimientoDeCascos(await repoCascos.listarTodas(), {
    ...entrada,
    sucursalId,
  });
  if (error) throw new ErrorDeNegocio(error);
  // El repositorio deja el evento de alta en la bitácora.
  return repoCascos.crear({
    sucursalId,
    clienteId: cliente.id,
    tipo: entrada.tipo,
    sentido: entrada.sentido,
    cantidad: entrada.cantidad,
    fecha: entrada.fecha,
    referencia,
    registradoPor: usuarioId,
  });
}
