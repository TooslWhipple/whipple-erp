import { repoClientes } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import {
  cancelarSolicitud,
  repoAutorizaciones,
  solicitarAutorizacion,
} from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMoneda } from "@/nucleo/formato";
import { puede } from "@/nucleo/sesion/permisos";
import { repoRoles, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { totalesDeDocumento } from "../dominio/documentos";
import {
  PREFIJO_FOLIO_DESCUENTO,
  autorizacionDeDescuento,
  errorDeSolicitud,
  estadoDeSolicitudDeDescuento,
  montoDeSolicitud,
  partidasConDescuento,
  solicitudDeAutorizacionDescuento,
  textoDeMotivo,
  tipoDeVentaDeCliente,
  type MotivoDeDescuento,
  type PartidaDeDescuento,
  type SolicitudDeDescuento,
} from "../dominio/descuentos";
import type { Pedido } from "../dominio/tipos";
import { visiblesPara } from "../dominio/visibilidad";
import { repoSolicitudesDeDescuento } from "./repositorios-aprobaciones";
import { repoPedidos } from "./repositorios";

/*
 * Servicios de las solicitudes de descuento especial (sub-plan 13 del
 * catálogo 88, decisiones 9 a 11). La solicitud nace con su autorización y
 * su estado se lee de ella (C3): el pedido solo cambia cuando quien pidió
 * aplica una aceptada.
 */

const ETIQUETA = "Solicitudes de descuento";

async function registrarEstado(
  solicitud: SolicitudDeDescuento,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSolicitudesDeDescuento.coleccion,
    etiqueta: ETIQUETA,
    entidadId: solicitud.id,
    descripcion: `${solicitud.folio}: ${descripcion}`,
  });
}

async function solicitudDe(id: string): Promise<SolicitudDeDescuento> {
  const solicitud = await repoSolicitudesDeDescuento.obtener(id);
  if (!solicitud) {
    throw new ErrorDeNegocio(
      "No se encontró la solicitud de descuento. Puede que sea de otra sucursal.",
    );
  }
  return solicitud;
}

async function pedidoDe(id: string): Promise<Pedido> {
  const pedido = await repoPedidos.obtener(id);
  if (!pedido) {
    throw new ErrorDeNegocio("No se encontró el pedido. Puede que sea de otra sucursal.");
  }
  return pedido;
}

/**
 * Se pide descuento solo sobre un pedido que quien opera ve en
 * `/ventas/pedidos`: la misma regla de visibilidad (decisión 7, `visiblesPara`),
 * con `ventas.vendedores.ver-equipo` de su rol.
 */
async function exigirPedidoVisible(pedido: Pedido): Promise<void> {
  const { usuarioId } = contextoDatos();
  const [usuarios, roles] = await Promise.all([
    repoUsuarios.listarTodas(),
    repoRoles.listarTodas(),
  ]);
  const rolId = usuarios.find((u) => u.id === usuarioId)?.rolId;
  const verEquipo = puede(
    roles.find((r) => r.id === rolId),
    "ventas.vendedores.ver-equipo",
  );
  if (visiblesPara([pedido], usuarioId, verEquipo).length === 0) {
    throw new ErrorDeNegocio(
      `El pedido ${pedido.folio} es de otro vendedor: solo pides descuento sobre tus pedidos.`,
    );
  }
}

/**
 * Pide un descuento especial sobre un pedido abierto de la sucursal activa:
 * valida las reglas, crea la solicitud con su folio y pide su autorización;
 * si la autorización no se puede pedir, la solicitud se borra.
 */
export async function solicitarDescuento(entrada: {
  pedidoId: string;
  partidas: readonly PartidaDeDescuento[];
  motivo: MotivoDeDescuento;
  nota?: string;
}): Promise<SolicitudDeDescuento> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(
      "Elige una sucursal: el descuento se pide en la del pedido.",
    );
  }
  const pedido = await pedidoDe(entrada.pedidoId);
  await exigirPedidoVisible(pedido);
  const [solicitudes, autorizaciones, cliente] = await Promise.all([
    repoSolicitudesDeDescuento.listarTodas(),
    repoAutorizaciones.listarTodas(),
    repoClientes.obtener(pedido.clienteId),
  ]);
  const error = errorDeSolicitud(pedido, entrada, solicitudes, autorizaciones);
  if (error) throw new ErrorDeNegocio(error);
  if (!cliente) throw new ErrorDeNegocio("No se encontró el cliente del pedido.");
  const nota = entrada.nota?.trim();
  const { hoy } = contextoDatos();
  const solicitud = await repoSolicitudesDeDescuento.crear({
    folio: siguienteFolio(
      PREFIJO_FOLIO_DESCUENTO,
      solicitudes.map((s) => s.folio),
      anioDe(hoy),
    ),
    pedidoId: pedido.id,
    clienteId: cliente.id,
    tipoDeVenta: tipoDeVentaDeCliente(cliente),
    partidas: entrada.partidas.map((p) => ({ ...p })),
    motivo: entrada.motivo,
    ...(nota ? { nota } : {}),
    monto: montoDeSolicitud(pedido, entrada.partidas),
    sucursalId: pedido.sucursalId,
  });
  try {
    const autorizacion = await solicitarAutorizacion(
      solicitudDeAutorizacionDescuento(solicitud, textoDeMotivo(entrada.motivo, nota)),
    );
    await registrarEstado(solicitud, `enviada a autorizar (${autorizacion.folio})`);
  } catch (error) {
    await repoSolicitudesDeDescuento.eliminar(solicitud.id);
    throw error;
  }
  return solicitud;
}

/**
 * Aplica una solicitud aceptada a su pedido todavía abierto: solo quien la
 * pidió (decisión 11). Reescribe los descuentos de sus partidas y los totales
 * con `totalesDeDocumento`, una sola vez.
 */
export async function aplicarDescuentoAutorizado(id: string): Promise<Pedido> {
  const solicitud = await solicitudDe(id);
  const [pedido, autorizaciones] = await Promise.all([
    pedidoDe(solicitud.pedidoId),
    repoAutorizaciones.listarTodas(),
  ]);
  const autorizacion = autorizacionDeDescuento(solicitud, autorizaciones);
  if (!autorizacion || autorizacion.solicitadaPor !== contextoDatos().usuarioId) {
    throw new ErrorDeNegocio("Solo quien pidió el descuento puede aplicarlo al pedido.");
  }
  const estado = estadoDeSolicitudDeDescuento(solicitud, autorizacion, pedido);
  if (estado !== "ACEPTADA") {
    throw new ErrorDeNegocio(
      `La solicitud ${solicitud.folio} no está aceptada: solo se aplica una aceptada.`,
    );
  }
  if (solicitud.aplicadaEn) {
    throw new ErrorDeNegocio(`La solicitud ${solicitud.folio} ya se aplicó al pedido.`);
  }
  if (pedido.estado !== "ABIERTO") {
    throw new ErrorDeNegocio(
      `El pedido ${pedido.folio} ya no está abierto: el descuento no se puede aplicar.`,
    );
  }
  const partidas = partidasConDescuento(pedido, solicitud.partidas);
  const actualizado = await repoPedidos.actualizar(pedido.id, {
    partidas,
    ...totalesDeDocumento(partidas, pedido.tasaIva),
  });
  await repoSolicitudesDeDescuento.actualizar(solicitud.id, {
    aplicadaEn: contextoDatos().ahora,
  });
  await registrarEstado(
    solicitud,
    `aplicada al pedido ${pedido.folio}, que queda en ${formatMoneda(actualizado.total)}`,
  );
  return actualizado;
}

/**
 * Retira una solicitud pendiente: solo quien la pidió. Cancela su
 * autorización y deja la fecha y el motivo de la invalidación.
 */
export async function invalidarSolicitudDeDescuento(
  id: string,
  motivo: string,
): Promise<SolicitudDeDescuento> {
  const limpio = motivo.trim();
  if (!limpio) throw new ErrorDeNegocio("Escribe por qué se invalida la solicitud.");
  const solicitud = await solicitudDe(id);
  const autorizacion = autorizacionDeDescuento(
    solicitud,
    await repoAutorizaciones.listarTodas(),
  );
  const { usuarioId, ahora } = contextoDatos();
  if (!autorizacion || autorizacion.solicitadaPor !== usuarioId) {
    throw new ErrorDeNegocio(
      "Solo quien pidió el descuento puede invalidar la solicitud.",
    );
  }
  if (solicitud.invalidadaEn || autorizacion.estado !== "PENDIENTE") {
    throw new ErrorDeNegocio("Solo se invalida una solicitud pendiente.");
  }
  await cancelarSolicitud(autorizacion.id);
  const invalidada = await repoSolicitudesDeDescuento.actualizar(solicitud.id, {
    invalidadaEn: ahora,
    motivoDeInvalidacion: limpio,
  });
  await registrarEstado(invalidada, `invalidada: ${limpio}`);
  return invalidada;
}
