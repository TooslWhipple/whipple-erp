import { sumar } from "@/nucleo/dinero";
import { finDeMes, inicioDeMes } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ESTADOS_ORDEN,
  comprasPorProveedor,
  estadoDeOrden,
  importePorRecibir,
} from "../dominio/compras";
import type { EstadoOrden, OrdenCompra } from "../dominio/tipos";

export { avanceDeRecepcion } from "../dominio/compras";

export type FiltroEstadoOrden = "TODAS" | EstadoOrden;

export const PESTANAS_ORDEN: readonly FiltroEstadoOrden[] = ["TODAS", ...ESTADOS_ORDEN];

/** Recibida por completo y todavía sin la factura del proveedor (sin cuenta por pagar). */
export function recibidaSinFactura(orden: OrdenCompra): boolean {
  return estadoDeOrden(orden) === "RECIBIDA" && !orden.cuentaPorPagarId;
}

export interface KpisOrdenes {
  /** Emitidas o recibidas parcialmente. */
  abiertas: number;
  /** Sin IVA. */
  importePorRecibir: number;
  recibidasSinFactura: number;
  /** Total con IVA de las órdenes del mes de `hoy`, sin canceladas. */
  comprasDelMes: number;
}

export function kpisOrdenes(ordenes: readonly OrdenCompra[], hoy: FechaISO): KpisOrdenes {
  return {
    abiertas: ordenes.filter((orden) => {
      const estado = estadoDeOrden(orden);
      return estado === "EMITIDA" || estado === "RECIBIDA_PARCIAL";
    }).length,
    importePorRecibir: importePorRecibir(ordenes),
    recibidasSinFactura: ordenes.filter(recibidaSinFactura).length,
    comprasDelMes: sumar(
      comprasPorProveedor(ordenes, inicioDeMes(hoy), finDeMes(hoy)).map((p) => p.total),
    ),
  };
}

export function conteoPorEstado(
  ordenes: readonly OrdenCompra[],
): Record<FiltroEstadoOrden, number> {
  const conteo: Record<FiltroEstadoOrden, number> = {
    TODAS: ordenes.length,
    EMITIDA: 0,
    RECIBIDA_PARCIAL: 0,
    RECIBIDA: 0,
    CANCELADA: 0,
  };
  for (const orden of ordenes) {
    conteo[estadoDeOrden(orden)] += 1;
  }
  return conteo;
}

/** Filtra por estado (o solo las recibidas sin factura), de la más reciente a la más antigua. */
export function filtrarOrdenes(
  ordenes: readonly OrdenCompra[],
  filtro: { estado: FiltroEstadoOrden; soloSinFactura: boolean },
): OrdenCompra[] {
  return ordenes
    .filter(
      (orden) =>
        (filtro.estado === "TODAS" || estadoDeOrden(orden) === filtro.estado) &&
        (!filtro.soloSinFactura || recibidaSinFactura(orden)),
    )
    .sort((a, b) =>
      a.fecha === b.fecha
        ? b.folio.localeCompare(a.folio)
        : b.fecha.localeCompare(a.fecha),
    );
}
