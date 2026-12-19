import { horaDe } from "@/modulos/logistica";
import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { HoraDelDia, Indicacion, TomaDelDia, TomaRegistrada } from "./tipos";

/*
 * Reglas del tratamiento de la app de salud (decisión 5 del sub-plan 20b): una
 * indicación vigente espera `24 ÷ cadaHoras` tomas por día, con horarios
 * sugeridos desde las 08:00, y la adherencia mide los 7 días anteriores a hoy.
 */

export const UMBRAL_DE_ADHERENCIA = 0.8;

const PRIMERA_TOMA_EN_MINUTOS = 8 * 60;
const MINUTOS_POR_DIA = 24 * 60;

/** Si la indicación aplica ese día: de `desde` a `hasta`, ambos inclusive. */
export function vigente(
  indicacion: Pick<Indicacion, "desde" | "hasta">,
  fecha: FechaISO,
): boolean {
  return indicacion.desde <= fecha && fecha <= indicacion.hasta;
}

/** Las tomas que espera la indicación ese día: 0 si no está vigente. */
export function tomasEsperadasDelDia(
  indicacion: Pick<Indicacion, "desde" | "hasta" | "cadaHoras">,
  fecha: FechaISO,
): number {
  return vigente(indicacion, fecha) ? 24 / indicacion.cadaHoras : 0;
}

/** Los horarios sugeridos de cada día: desde las 08:00, uno cada `cadaHoras` («00:00» pasada la medianoche). */
export function horariosSugeridos(
  indicacion: Pick<Indicacion, "cadaHoras">,
): HoraDelDia[] {
  const tomas = 24 / indicacion.cadaHoras;
  return Array.from({ length: tomas }, (_, i) =>
    horaDe((PRIMERA_TOMA_EN_MINUTOS + i * indicacion.cadaHoras * 60) % MINUTOS_POR_DIA),
  );
}

/** Una fila por horario sugerido de hoy de cada indicación vigente; registrada si hay una toma con esa hora. */
export function tomasDeHoy(
  indicaciones: readonly Indicacion[],
  tomas: readonly TomaRegistrada[],
  hoy: FechaISO,
): TomaDelDia[] {
  return indicaciones
    .filter((indicacion) => vigente(indicacion, hoy))
    .flatMap((indicacion) =>
      horariosSugeridos(indicacion).map((hora) => ({
        indicacion,
        hora,
        registrada: tomas.some(
          (t) => t.indicacionId === indicacion.id && t.fecha === hoy && t.hora === hora,
        ),
      })),
    );
}

/**
 * Tomas registradas ÷ tomas esperadas en los `dias` anteriores a hoy (hoy no
 * cuenta), solo de las indicaciones que recibe y dentro de sus días vigentes;
 * tope 100 %. `null` si no hubo tomas que medir.
 */
export function adherencia(
  indicaciones: readonly Indicacion[],
  tomas: readonly TomaRegistrada[],
  hoy: FechaISO,
  dias = 7,
): number | null {
  let esperadas = 0;
  let registradas = 0;
  for (let atras = dias; atras >= 1; atras--) {
    const fecha = sumarDias(hoy, -atras);
    for (const indicacion of indicaciones) {
      const esperadasDelDia = tomasEsperadasDelDia(indicacion, fecha);
      if (esperadasDelDia === 0) continue;
      esperadas += esperadasDelDia;
      const horarios = new Set(horariosSugeridos(indicacion));
      const cubiertos = new Set(
        tomas
          .filter(
            (t) =>
              t.indicacionId === indicacion.id &&
              t.fecha === fecha &&
              horarios.has(t.hora),
          )
          .map((t) => t.hora),
      );
      registradas += cubiertos.size;
    }
  }
  return esperadas === 0 ? null : Math.min(1, registradas / esperadas);
}

/** Verde desde el umbral, ámbar debajo; `null` sin nada que medir. */
export function nivelDeAdherencia(fraccion: number | null): "verde" | "ambar" | null {
  if (fraccion === null) return null;
  return fraccion >= UMBRAL_DE_ADHERENCIA ? "verde" : "ambar";
}
