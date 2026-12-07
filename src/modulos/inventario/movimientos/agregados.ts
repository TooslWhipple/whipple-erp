import type { FechaISO } from "@/nucleo/tipos";

import {
  CLASES_MOVIMIENTO,
  claseDeMovimiento,
  ordenarMovimientos,
} from "../dominio/existencias";
import type { ClaseMovimiento, MovimientoInventario } from "../dominio/tipos";

export type FiltroClase = "TODOS" | ClaseMovimiento;

export interface FiltrosMovimientos {
  clase: FiltroClase;
  almacenId?: string;
  desde?: FechaISO;
  hasta?: FechaISO;
}

export const SIN_FILTROS_MOVIMIENTOS: FiltrosMovimientos = { clase: "TODOS" };

export function hayFiltrosMovimientos(filtros: FiltrosMovimientos): boolean {
  return (
    filtros.clase !== "TODOS" ||
    filtros.almacenId !== undefined ||
    filtros.desde !== undefined ||
    filtros.hasta !== undefined
  );
}

/** Filtros de almacén y fechas (todo salvo la clase, que va en las pestañas). */
function enAlcance(
  movimiento: MovimientoInventario,
  filtros: FiltrosMovimientos,
): boolean {
  return (
    (filtros.almacenId === undefined || movimiento.almacenId === filtros.almacenId) &&
    (filtros.desde === undefined || movimiento.fecha >= filtros.desde) &&
    (filtros.hasta === undefined || movimiento.fecha <= filtros.hasta)
  );
}

/** Movimientos que cumplen los filtros, del más reciente al más antiguo. */
export function filtrarMovimientos(
  movimientos: readonly MovimientoInventario[],
  filtros: FiltrosMovimientos,
): MovimientoInventario[] {
  return ordenarMovimientos(
    movimientos.filter(
      (m) =>
        enAlcance(m, filtros) &&
        (filtros.clase === "TODOS" || claseDeMovimiento(m) === filtros.clase),
    ),
  ).reverse();
}

/** Conteo de cada pestaña con los demás filtros aplicados. */
export function conteoPorClase(
  movimientos: readonly MovimientoInventario[],
  filtros: FiltrosMovimientos,
): Record<FiltroClase, number> {
  const visibles = movimientos.filter((m) => enAlcance(m, filtros));
  const conteo: Record<FiltroClase, number> = {
    TODOS: visibles.length,
    ENTRADA: 0,
    SALIDA: 0,
    AJUSTE: 0,
    TRASPASO: 0,
  };
  for (const movimiento of visibles) {
    conteo[claseDeMovimiento(movimiento)] += 1;
  }
  return conteo;
}

export const PESTANAS_MOVIMIENTO: readonly FiltroClase[] = [
  "TODOS",
  ...CLASES_MOVIMIENTO,
];
