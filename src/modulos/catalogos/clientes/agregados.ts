import { mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { Cliente } from "../dominio/tipos";

export type FiltroEstado = "todos" | "activos" | "inactivos";

export interface FiltrosClientes {
  estado: FiltroEstado;
  /** `undefined`: todos los vendedores. */
  vendedorId?: string;
}

/** Clientes que pasan los filtros de estado y vendedor. */
export function filtrarClientes(
  clientes: readonly Cliente[],
  filtros: FiltrosClientes,
): Cliente[] {
  return clientes.filter(
    (cliente) =>
      (filtros.estado === "todos" || (filtros.estado === "activos") === cliente.activo) &&
      (filtros.vendedorId === undefined || cliente.vendedorId === filtros.vendedorId),
  );
}

/** Conteo para las pestañas de estado. */
export function conteoPorEstado(
  clientes: readonly Cliente[],
): Record<FiltroEstado, number> {
  const activos = clientes.filter((cliente) => cliente.activo).length;
  return { todos: clientes.length, activos, inactivos: clientes.length - activos };
}

export interface KpisClientes {
  activos: number;
  /** Activos con días de crédito mayores que cero. */
  conCredito: number;
  /** Clientes dados de alta en el mes de `hoy`. */
  altasDelMes: number;
}

export function kpisClientes(clientes: readonly Cliente[], hoy: FechaISO): KpisClientes {
  const activos = clientes.filter((cliente) => cliente.activo);
  return {
    activos: activos.length,
    conCredito: activos.filter((cliente) => cliente.diasCredito > 0).length,
    altasDelMes: clientes.filter(
      (cliente) => mesDe(cliente.creadoEn.slice(0, 10)) === mesDe(hoy),
    ).length,
  };
}
