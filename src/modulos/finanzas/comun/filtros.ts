import type { FechaISO } from "@/nucleo/tipos";

import { ESTADOS_CUENTA, estadoDeCuenta } from "../dominio/cuentas";
import type { CuentaBase, EstadoCuenta } from "../dominio/tipos";

/** Pestaña de estado: "Todas" son las no canceladas; las canceladas tienen la suya. */
export type FiltroEstado = "TODAS" | EstadoCuenta;

export interface RangoFechas {
  desde?: FechaISO;
  hasta?: FechaISO;
}

/** Filtros comunes de las pantallas de cuentas; `undefined` es "cualquiera". */
export interface FiltrosCuenta {
  estado: FiltroEstado;
  terceroId?: string;
  proyectoId?: string;
  categoriaId?: string;
  emision: RangoFechas;
  vencimiento: RangoFechas;
}

export const SIN_FILTROS: FiltrosCuenta = {
  estado: "TODAS",
  emision: {},
  vencimiento: {},
};

/** ¿La fecha cae en el rango? Sin límites, sí; con límites, una fecha ausente no entra. */
export function enRango(fecha: FechaISO | undefined, rango: RangoFechas): boolean {
  if (rango.desde === undefined && rango.hasta === undefined) {
    return true;
  }
  if (fecha === undefined) {
    return false;
  }
  return (
    (rango.desde === undefined || fecha >= rango.desde) &&
    (rango.hasta === undefined || fecha <= rango.hasta)
  );
}

export function rangoActivo(rango: RangoFechas): boolean {
  return rango.desde !== undefined || rango.hasta !== undefined;
}

/** ¿Hay algún filtro distinto de los de inicio? */
export function hayFiltros(filtros: FiltrosCuenta): boolean {
  return (
    filtros.estado !== "TODAS" ||
    filtros.terceroId !== undefined ||
    filtros.proyectoId !== undefined ||
    filtros.categoriaId !== undefined ||
    rangoActivo(filtros.emision) ||
    rangoActivo(filtros.vencimiento)
  );
}

/** Todos los filtros salvo el estado: lo que también acota los conteos de las pestañas. */
export function filtrarPorDatos<T extends CuentaBase>(
  cuentas: readonly T[],
  filtros: FiltrosCuenta,
  terceroDe: (cuenta: T) => string,
): T[] {
  return cuentas.filter(
    (cuenta) =>
      (filtros.terceroId === undefined || terceroDe(cuenta) === filtros.terceroId) &&
      (filtros.proyectoId === undefined || cuenta.proyectoId === filtros.proyectoId) &&
      (filtros.categoriaId === undefined || cuenta.categoriaId === filtros.categoriaId) &&
      enRango(cuenta.fechaEmision, filtros.emision) &&
      enRango(cuenta.fechaVencimiento, filtros.vencimiento),
  );
}

/** ¿La cuenta entra en la pestaña de estado? "Todas" deja fuera las canceladas. */
export function coincideEstado(
  cuenta: CuentaBase,
  estado: FiltroEstado,
  hoy: FechaISO,
): boolean {
  const derivado = estadoDeCuenta(cuenta, hoy);
  return estado === "TODAS" ? derivado !== "CANCELADA" : derivado === estado;
}

export function filtrarCuentasBase<T extends CuentaBase>(
  cuentas: readonly T[],
  filtros: FiltrosCuenta,
  terceroDe: (cuenta: T) => string,
  hoy: FechaISO,
): T[] {
  return filtrarPorDatos(cuentas, filtros, terceroDe).filter((cuenta) =>
    coincideEstado(cuenta, filtros.estado, hoy),
  );
}

/** Conteo de cada pestaña: "Todas" es la suma de los cuatro estados vigentes. */
export function conteoPorEstado(
  cuentas: readonly CuentaBase[],
  hoy: FechaISO,
): Record<FiltroEstado, number> {
  const conteo = Object.fromEntries(
    ESTADOS_CUENTA.map((estado) => [estado, 0]),
  ) as Record<EstadoCuenta, number>;
  for (const cuenta of cuentas) {
    conteo[estadoDeCuenta(cuenta, hoy)] += 1;
  }
  return { ...conteo, TODAS: cuentas.length - conteo.CANCELADA };
}
