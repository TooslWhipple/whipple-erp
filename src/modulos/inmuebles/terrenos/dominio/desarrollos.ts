import type { TonoChip } from "@/components/shared";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { Desarrollo, EtapaDesarrollo, Semaforo } from "./tipos";

/** Las etapas de un desarrollo, en orden. */
export const ETAPAS_DESARROLLO: readonly EtapaDesarrollo[] = [
  "PROSPECCION",
  "DUE_DILIGENCE",
  "PERMISOS",
  "CONSTRUCCION",
  "PREVENTA",
  "ABIERTO",
];

export const ETIQUETA_ETAPA: Record<EtapaDesarrollo, string> = {
  PROSPECCION: "Prospección",
  DUE_DILIGENCE: "Due diligence",
  PERMISOS: "Permisos",
  CONSTRUCCION: "Construcción",
  PREVENTA: "Preventa",
  ABIERTO: "Abierto",
};

/** Etapas en que ya se apartan y venden lotes (decisión 16). */
export const ETAPAS_DE_VENTA: readonly EtapaDesarrollo[] = ["PREVENTA", "ABIERTO"];

export function seVendenLotes(desarrollo: Pick<Desarrollo, "etapa">): boolean {
  return ETAPAS_DE_VENTA.includes(desarrollo.etapa);
}

/** Puntos de avance por debajo de lo esperado que aún son verdes; hasta 25, amarillo. */
export const HOLGURA_VERDE = 10;
export const HOLGURA_AMARILLO = 25;

export const ETIQUETA_SEMAFORO: Record<Semaforo, string> = {
  VERDE: "En tiempo",
  AMARILLO: "Con retraso",
  ROJO: "En riesgo",
};

export const TONO_SEMAFORO: Record<Semaforo, TonoChip> = {
  VERDE: "verde",
  AMARILLO: "ambar",
  ROJO: "rojo",
};

/** Avance esperado (0 a 100) en línea recta entre el inicio y la fecha objetivo. */
export function avanceEsperado(
  desarrollo: Pick<Desarrollo, "inicio" | "fechaObjetivo">,
  hoy: FechaISO,
): number {
  const total = diasEntre(desarrollo.inicio, desarrollo.fechaObjetivo);
  if (total <= 0) return 100;
  const corrido = diasEntre(desarrollo.inicio, hoy);
  return Math.min(100, Math.max(0, (corrido / total) * 100));
}

/**
 * Semáforo de finco (decisión 14): un desarrollo abierto siempre es verde; con
 * la fecha objetivo vencida y sin 100% de avance, rojo; si no, verde hasta 10
 * puntos por debajo del avance esperado, amarillo hasta 25 y rojo más allá.
 */
export function semaforoDesarrollo(
  desarrollo: Pick<Desarrollo, "etapa" | "avancePct" | "inicio" | "fechaObjetivo">,
  hoy: FechaISO,
): Semaforo {
  if (desarrollo.etapa === "ABIERTO") return "VERDE";
  if (desarrollo.avancePct < 100 && desarrollo.fechaObjetivo < hoy) return "ROJO";
  const brecha = avanceEsperado(desarrollo, hoy) - desarrollo.avancePct;
  if (brecha <= HOLGURA_VERDE) return "VERDE";
  return brecha <= HOLGURA_AMARILLO ? "AMARILLO" : "ROJO";
}

/** La etapa vecina en la dirección dada; `undefined` en los extremos. */
export function etapaVecina(
  etapa: EtapaDesarrollo,
  direccion: 1 | -1,
): EtapaDesarrollo | undefined {
  return ETAPAS_DESARROLLO[ETAPAS_DESARROLLO.indexOf(etapa) + direccion];
}

/** Motivo por el que los datos de un desarrollo no son válidos, o `null`. */
export function errorDeDesarrollo(
  datos: Pick<
    Desarrollo,
    "nombre" | "inicio" | "fechaObjetivo" | "areaM2" | "costoAdquisicion"
  >,
): string | null {
  if (!datos.nombre.trim()) return "Escribe el nombre del desarrollo.";
  if (!datos.inicio || !datos.fechaObjetivo)
    return "Elige el inicio y la fecha objetivo.";
  if (datos.fechaObjetivo <= datos.inicio) {
    return "La fecha objetivo debe ser posterior al inicio.";
  }
  if (!(datos.areaM2 > 0)) return "El área debe ser mayor que cero.";
  if (!(datos.costoAdquisicion >= 0))
    return "El costo de adquisición no puede ser negativo.";
  return null;
}

/** Motivo por el que un avance no es válido, o `null`: un entero de 0 a 100. */
export function errorDeAvance(avancePct: number): string | null {
  return Number.isInteger(avancePct) && avancePct >= 0 && avancePct <= 100
    ? null
    : "El avance va de 0 a 100%.";
}
