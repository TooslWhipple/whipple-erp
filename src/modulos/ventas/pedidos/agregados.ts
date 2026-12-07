import { sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import { pedidosSinFacturar } from "../dominio/reportes";
import type { Cotizacion, EstadoPedido, Pedido } from "../dominio/tipos";
import { deVendedor, visiblesPara } from "../dominio/visibilidad";

export type FiltroEstadoPedido = EstadoPedido | "TODOS";

export const ESTADOS_PEDIDO: readonly EstadoPedido[] = [
  "ABIERTO",
  "FACTURADO",
  "CANCELADO",
];

/** Lo que ve quien entra (decisión 7), filtrado por vendedor (solo con ver-equipo). */
export function pedidosVisibles(
  pedidos: readonly Pedido[],
  alcance: { usuarioId: string | undefined; verEquipo: boolean },
  vendedorId: string,
): Pedido[] {
  const visibles = visiblesPara(pedidos, alcance.usuarioId, alcance.verEquipo);
  return alcance.verEquipo ? deVendedor(visibles, vendedorId) : visibles;
}

export function conteoPorEstado(
  pedidos: readonly Pedido[],
): Record<FiltroEstadoPedido, number> {
  return {
    TODOS: pedidos.length,
    ABIERTO: pedidos.filter((p) => p.estado === "ABIERTO").length,
    FACTURADO: pedidos.filter((p) => p.estado === "FACTURADO").length,
    CANCELADO: pedidos.filter((p) => p.estado === "CANCELADO").length,
  };
}

export function filtrarPorEstado(
  pedidos: readonly Pedido[],
  estado: FiltroEstadoPedido,
): Pedido[] {
  return estado === "TODOS" ? [...pedidos] : pedidos.filter((p) => p.estado === estado);
}

export interface KpisPedidos {
  abiertos: number;
  /** Total con IVA de los abiertos. */
  porFacturar: number;
  /** El abierto más antiguo, o `null` si no hay. */
  masAntiguo: { folio: string; diasAbierto: number } | null;
}

export function kpisPedidos(pedidos: readonly Pedido[], hoy: FechaISO): KpisPedidos {
  const sinFacturar = pedidosSinFacturar(pedidos, hoy);
  const primero = sinFacturar[0];
  return {
    abiertos: sinFacturar.length,
    porFacturar: sumar(sinFacturar.map((p) => p.total)),
    masAntiguo: primero
      ? { folio: primero.folio, diasAbierto: primero.diasAbierto }
      : null,
  };
}

/** Cotizaciones que pueden dar pedido: aceptadas, con cliente y sin un pedido vigente (decisión 18). */
export function cotizacionesParaPedido(
  cotizaciones: readonly Cotizacion[],
  pedidos: readonly Pedido[],
): Cotizacion[] {
  const conPedido = new Set(
    pedidos.filter((p) => p.estado !== "CANCELADO").map((p) => p.cotizacionId),
  );
  return cotizaciones.filter(
    (c) => c.estado === "ACEPTADA" && c.clienteId !== undefined && !conPedido.has(c.id),
  );
}
