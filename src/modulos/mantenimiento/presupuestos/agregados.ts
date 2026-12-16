import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { anioDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  consumoDelCentro,
  disponibleDe,
  fraccionUsada,
  nivelPresupuesto,
  presupuestoDe,
  type NivelPresupuesto,
} from "../dominio/presupuesto";
import type {
  CentroDeMantenimiento,
  OrdenDeMantenimiento,
  PresupuestoDeMantenimiento,
} from "../dominio/tipos";

/** El presupuesto de un centro en un año: monto, usado, disponible y nivel. */
export interface FilaPresupuesto {
  centro: CentroDeMantenimiento;
  usado: number;
  /** Sin presupuesto capturado ese año, no hay monto ni nivel. */
  presupuesto?: PresupuestoDeMantenimiento;
  disponible?: number;
  fraccion?: number;
  nivel?: NivelPresupuesto;
}

export function filasPresupuesto(
  centros: readonly CentroDeMantenimiento[],
  presupuestos: readonly PresupuestoDeMantenimiento[],
  ordenes: readonly OrdenDeMantenimiento[],
  autorizaciones: readonly Autorizacion[],
  anio: number,
): FilaPresupuesto[] {
  return centros
    .map((centro): FilaPresupuesto => {
      const usado = consumoDelCentro(centro.id, anio, ordenes, autorizaciones);
      const presupuesto = presupuestoDe(centro.id, anio, presupuestos);
      if (!presupuesto) return { centro, usado };
      return {
        centro,
        usado,
        presupuesto,
        disponible: disponibleDe(presupuesto.monto, usado),
        fraccion: fraccionUsada(presupuesto.monto, usado),
        nivel: nivelPresupuesto(presupuesto.monto, usado),
      };
    })
    .sort((a, b) => (b.fraccion ?? -1) - (a.fraccion ?? -1));
}

/** Totales del año: lo presupuestado, lo usado en los centros con presupuesto y los que están fuera de rango. */
export function totalesPresupuesto(filas: readonly FilaPresupuesto[]): {
  monto: number;
  usado: number;
  enAlerta: number;
  enSobregiro: number;
} {
  const conPresupuesto = filas.flatMap((f) =>
    f.presupuesto ? [{ monto: f.presupuesto.monto, usado: f.usado }] : [],
  );
  return {
    monto: conPresupuesto.reduce((suma, f) => suma + f.monto, 0),
    usado: conPresupuesto.reduce((suma, f) => suma + f.usado, 0),
    enAlerta: filas.filter((f) => f.nivel === "ALERTA").length,
    enSobregiro: filas.filter((f) => f.nivel === "SOBREGIRO").length,
  };
}

/** Años del selector: los que tienen presupuesto, más el de hoy y el siguiente. */
export function aniosDelSelector(
  presupuestos: readonly PresupuestoDeMantenimiento[],
  hoy: FechaISO,
): number[] {
  const actual = anioDe(hoy);
  return [...new Set([...presupuestos.map((p) => p.anio), actual, actual + 1])].sort(
    (a, b) => b - a,
  );
}
