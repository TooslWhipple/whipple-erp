import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { formatCantidad } from "@/nucleo/formato";

import {
  autorizacionDeDescuento,
  estadoDeSolicitudDeDescuento,
  type EstadoDeDescuento,
  type SolicitudDeDescuento,
} from "../dominio/descuentos";
import type { Pedido } from "../dominio/tipos";

/*
 * Agregados de la pantalla de solicitudes de descuento (sub-plan 13 del
 * catálogo 88): el estado ya derivado de cada solicitud y el conteo por pestaña.
 */

/** El estado de cada solicitud, por su id, leído de su autorización y su pedido. */
export function estadosDeSolicitudes(
  solicitudes: readonly SolicitudDeDescuento[],
  autorizaciones: readonly Autorizacion[],
  pedidos: readonly Pick<Pedido, "id" | "estado">[],
): Map<string, EstadoDeDescuento> {
  const pedidoDe = new Map(pedidos.map((p) => [p.id, p]));
  return new Map(
    solicitudes.map((s) => [
      s.id,
      estadoDeSolicitudDeDescuento(
        s,
        autorizacionDeDescuento(s, autorizaciones),
        pedidoDe.get(s.pedidoId),
      ),
    ]),
  );
}

/** Cuántas solicitudes caen en cada pestaña. */
export function conteoPorPestana(
  estados: ReadonlyMap<string, EstadoDeDescuento>,
): Record<EstadoDeDescuento, number> {
  const conteo: Record<EstadoDeDescuento, number> = {
    PENDIENTE: 0,
    ACEPTADA: 0,
    RECHAZADA: 0,
    INVALIDADA: 0,
  };
  for (const estado of estados.values()) conteo[estado] += 1;
  return conteo;
}

/** «2 artículos»: las partidas que lleva la solicitud. */
export function textoDeArticulos(
  solicitud: Pick<SolicitudDeDescuento, "partidas">,
): string {
  return formatCantidad(solicitud.partidas.length, "artículo", "artículos");
}
