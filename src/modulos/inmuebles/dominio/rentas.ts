import type { TonoChip } from "@/components/shared";
import type { FechaISO } from "@/nucleo/tipos";

import { contratoVigenteDe } from "./ocupacion";
import type { ContratoRenta, Local } from "./tipos";

/** Meta de cumplimiento por omisión y sus límites, en %. */
export const META_CUMPLIMIENTO_DEFECTO = 98;
export const META_CUMPLIMIENTO_MINIMA = 50;
export const META_CUMPLIMIENTO_MAXIMA = 120;

/** Margen sobre el mínimo (fracción) por debajo del cual un local rentado está «ajustado». */
export const MARGEN_AJUSTADO = 0.05;

/** Rango de la renta contratada frente al mínimo del local. */
export type RangoRenta = "BAJO_MINIMO" | "EN_MINIMO" | "HASTA_5" | "HASTA_10" | "MAS_10";

/** Del peor al mejor. */
export const RANGOS_RENTA: readonly RangoRenta[] = [
  "BAJO_MINIMO",
  "EN_MINIMO",
  "HASTA_5",
  "HASTA_10",
  "MAS_10",
];

export const ETIQUETA_RANGO_RENTA: Record<RangoRenta, string> = {
  BAJO_MINIMO: "Bajo el mínimo",
  EN_MINIMO: "En el mínimo",
  HASTA_5: "Hasta 5% arriba",
  HASTA_10: "Hasta 10% arriba",
  MAS_10: "Más de 10% arriba",
};

export const TONO_RANGO_RENTA: Record<RangoRenta, TonoChip> = {
  BAJO_MINIMO: "rojo",
  EN_MINIMO: "ambar",
  HASTA_5: "ambar",
  HASTA_10: "azul",
  MAS_10: "verde",
};

export interface RentaVsMinimo {
  /** Renta menos mínimo, en pesos (negativa bajo el mínimo). */
  diferencia: number;
  /** Diferencia como % del mínimo. */
  diferenciaPct: number;
  rango: RangoRenta;
}

/** Compara la renta contratada contra el mínimo del local. */
export function rentaVsMinimo(renta: number, minimo: number): RentaVsMinimo {
  const diferencia = renta - minimo;
  const diferenciaPct = minimo > 0 ? (diferencia / minimo) * 100 : 0;
  const rango: RangoRenta =
    diferencia < 0
      ? "BAJO_MINIMO"
      : diferencia === 0
        ? "EN_MINIMO"
        : diferenciaPct < 5
          ? "HASTA_5"
          : diferenciaPct < 10
            ? "HASTA_10"
            : "MAS_10";
  return { diferencia, diferenciaPct, rango };
}

/** Margen de un importe sobre el mínimo, como fracción; cero sin mínimo. */
export function margenSobreMinimo(importe: number, minimo: number): number {
  return minimo > 0 ? (importe - minimo) / minimo : 0;
}

export interface RentaOcupada {
  /** Renta contratada vigente. */
  renta: number;
  rentaPlaneada: number;
}

export interface RentaDisponible {
  precioVigente: number;
  rentaPlaneada: number;
}

export interface CumplimientoPlan {
  planeada: number;
  contratada: number;
  /** Renta contratada entre renta planeada de los ocupados, en %. */
  cumplimientoPct: number;
  /** Lo mismo sumando los disponibles a precio de lista, en %. */
  potencialPct: number;
}

function porcentaje(parte: number, total: number): number {
  return total > 0 ? (parte / total) * 100 : 0;
}

/** Cumplimiento del plan de ingresos de una plaza y su potencial con los disponibles. */
export function cumplimientoPlan(
  ocupados: readonly RentaOcupada[],
  disponibles: readonly RentaDisponible[] = [],
): CumplimientoPlan {
  const contratada = ocupados.reduce((s, o) => s + o.renta, 0);
  const planeada = ocupados.reduce((s, o) => s + o.rentaPlaneada, 0);
  const listaLibre = disponibles.reduce((s, d) => s + d.precioVigente, 0);
  const planeadaLibre = disponibles.reduce((s, d) => s + d.rentaPlaneada, 0);
  return {
    planeada,
    contratada,
    cumplimientoPct: porcentaje(contratada, planeada),
    potencialPct: porcentaje(contratada + listaLibre, planeada + planeadaLibre),
  };
}

export interface RentasDeLocales {
  ocupados: RentaOcupada[];
  disponibles: RentaDisponible[];
}

/**
 * Separa los locales en ocupados (con la renta de su contrato vigente) y
 * disponibles (a precio de lista), listos para `cumplimientoPlan`. Un ocupado
 * sin contrato vigente no cuenta.
 */
export function rentasDeLocales(
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): RentasDeLocales {
  const resultado: RentasDeLocales = { ocupados: [], disponibles: [] };
  for (const local of locales) {
    if (local.estatus === "OCUPADO") {
      const vigente = contratoVigenteDe(local.id, contratos, hoy);
      if (vigente) {
        resultado.ocupados.push({
          renta: vigente.rentaMensual,
          rentaPlaneada: local.rentaPlaneada,
        });
      }
    } else if (local.estatus === "DISPONIBLE" || local.estatus === "EN_COTIZACION") {
      resultado.disponibles.push({
        precioVigente: local.precioVigente,
        rentaPlaneada: local.rentaPlaneada,
      });
    }
  }
  return resultado;
}
