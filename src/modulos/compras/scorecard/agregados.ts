import type { TonoChip } from "@/components/shared";

import {
  NIVELES_DE_SCORE,
  type NivelDeScore,
  type ScorecardDeProveedor,
} from "../dominio/scorecard";

/*
 * Agregados del Scorecard de proveedores (captura `p24-2`): las cuatro
 * tarjetas, las pastillas por nivel y la barra de merma contra su tolerancia.
 * Las reglas del puntaje viven en `dominio/scorecard.ts`.
 */

export type PestanaScorecard = "TODOS" | NivelDeScore;

export const PESTANAS_SCORECARD: readonly PestanaScorecard[] = [
  "TODOS",
  ...NIVELES_DE_SCORE,
];

/** Evaluados, puntaje promedio (entero), proveedores en rojo y alertas abiertas. */
export function indicadoresDeScorecard(scorecards: readonly ScorecardDeProveedor[]): {
  evaluados: number;
  promedio: number;
  rojos: number;
  alertas: number;
} {
  return {
    evaluados: scorecards.length,
    promedio:
      scorecards.length === 0
        ? 0
        : Math.round(scorecards.reduce((s, c) => s + c.score, 0) / scorecards.length),
    rojos: scorecards.filter((s) => s.nivel === "ROJO").length,
    alertas: scorecards.reduce((s, c) => s + c.alertas.length, 0),
  };
}

/** Cuántos proveedores hay en cada nivel, y el total. */
export function conteoPorNivel(
  scorecards: readonly Pick<ScorecardDeProveedor, "nivel">[],
): Record<PestanaScorecard, number> {
  const conteo: Record<PestanaScorecard, number> = {
    TODOS: scorecards.length,
    VERDE: 0,
    AMARILLO: 0,
    ROJO: 0,
  };
  for (const scorecard of scorecards) conteo[scorecard.nivel] += 1;
  return conteo;
}

/** Los de la pestaña, en el orden en que llegan (de mayor a menor puntaje). */
export function filtrarPorNivel<T extends Pick<ScorecardDeProveedor, "nivel">>(
  scorecards: readonly T[],
  pestana: PestanaScorecard,
): T[] {
  return scorecards.filter((s) => pestana === "TODOS" || s.nivel === pestana);
}

/** La barra de merma: llena al doble de la tolerancia, roja si la pasa. */
export function barraDeMerma(
  scorecard: Pick<ScorecardDeProveedor, "merma" | "tolerancia">,
): {
  valor: number;
  tono: TonoChip;
} {
  return {
    valor: Math.min(1, scorecard.merma / (scorecard.tolerancia * 2)),
    tono: scorecard.merma > scorecard.tolerancia ? "rojo" : "verde",
  };
}
