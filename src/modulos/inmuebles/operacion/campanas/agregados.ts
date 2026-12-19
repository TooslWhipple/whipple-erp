import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";

import type { ContratoRenta } from "../../dominio/tipos";
import type { CotizacionRenta } from "../../comercializacion/dominio/tipos";
import { indicadoresDeCampanas, type IndicadoresDeCampana } from "../dominio/campanas";
import type { Campana } from "../dominio/tipos";

/*
 * Lo que muestra la pantalla de campañas (paso 14 del sub-plan 12): cada
 * campaña con sus indicadores, ordenadas por renta cerrada.
 */

export const SIN_DATO = "Sin dato";

export interface FilaDeCampana {
  campana: Campana;
  indicadores: IndicadoresDeCampana;
}

/** Las campañas con sus indicadores, de la que más renta cerró a la que menos. */
export function filasDeCampanas(
  campanas: readonly Campana[],
  cotizaciones: readonly CotizacionRenta[],
  contratos: readonly ContratoRenta[],
): FilaDeCampana[] {
  const indicadores = indicadoresDeCampanas(campanas, cotizaciones, contratos);
  return campanas
    .map((campana, i) => ({ campana, indicadores: indicadores[i] }))
    .sort(
      (a, b) =>
        b.indicadores.rentaCerrada - a.indicadores.rentaCerrada ||
        a.campana.nombre.localeCompare(b.campana.nombre),
    );
}

/** Un cociente de la campaña, o «Sin dato» con divisor cero. */
export function textoDeConversion(conversion: number | null): string {
  return conversion === null ? SIN_DATO : formatPorcentaje(conversion);
}

export function textoDeCosto(costo: number | null): string {
  return costo === null ? SIN_DATO : formatMoneda(costo);
}

/** Si alguna campaña ya cerró un contrato: sin ninguno, la gráfica no tiene qué mostrar. */
export function hayGanados(filas: readonly FilaDeCampana[]): boolean {
  return filas.some((fila) => fila.indicadores.rentaCerrada > 0);
}
