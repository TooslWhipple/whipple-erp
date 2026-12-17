import type { TonoChip } from "@/components/shared";
import {
  ETIQUETA_LINEA_DE_SERVICIO,
  LINEAS_DE_SERVICIO,
  zonasDe,
  type EtapaDeServicio,
  type LineaDeServicio,
  type ServicioContratado,
} from "@/modulos/proyectos";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Eficiencia semanal por línea de servicio (decisión 7 del sub-plan 16): qué
 * tanto se cumplen a tiempo las etapas programadas de los servicios, por
 * región y semana. Porcentajes, metas y Δ en fracciones de 0 a 1. Diseño
 * propio, por validar con Allan.
 */

/** Semanas de la matriz, la actual incluida. */
export const SEMANAS_DE_EFICIENCIA = 8;

/** Meta de eficiencia de cada línea. */
export const META_POR_LINEA: Readonly<Record<LineaDeServicio, number>> = {
  RENTA_DE_EQUIPO: 0.9,
  INSTALACION: 0.85,
  MANTENIMIENTO: 0.85,
  INSPECCION: 0.9,
};

/** Meta de los renglones de región en la pestaña «General». */
export const META_GENERAL = 0.85;

/** Cuánto por debajo de la meta una celda sigue en ámbar y no en rojo. */
export const MARGEN_AMBAR = 0.1;

export const REGLA_DE_EFICIENCIA =
  "Eficiencia = etapas de servicio cumplidas a tiempo ÷ etapas programadas en la semana. Una etapa está programada si su fecha plan cae en la semana (de lunes a domingo) y ya llegó; está a tiempo si se completó en su fecha plan o antes.";

export type PestanaDeEficiencia = LineaDeServicio | "GENERAL";

export const PESTANAS_DE_EFICIENCIA: readonly PestanaDeEficiencia[] = [
  "GENERAL",
  ...LINEAS_DE_SERVICIO,
];

export const ETIQUETA_PESTANA_DE_EFICIENCIA: Readonly<
  Record<PestanaDeEficiencia, string>
> = {
  GENERAL: "General",
  ...ETIQUETA_LINEA_DE_SERVICIO,
};

/** Clave de la fila que pondera todas las regiones. */
export const CLAVE_FILA_GENERAL = "GENERAL";

export interface CeldaDeEficiencia {
  /** El lunes de la semana. */
  semana: FechaISO;
  programadas: number;
  aTiempo: number;
  /** Fracción de 0 a 1; `null` sin etapas programadas. */
  porcentaje: number | null;
}

export interface FilaDeEficiencia {
  clave: string;
  etiqueta: string;
  celdas: CeldaDeEficiencia[];
  /** Semana actual menos la anterior, en fracción; `null` si falta alguna. */
  delta: number | null;
  /** Fracción; `null` en la fila «General». */
  meta: number | null;
}

/** Los lunes de las semanas de la matriz, de la más antigua a la actual. */
export function semanasDeEficiencia(hoy: FechaISO): FechaISO[] {
  const actual = lunesDeSemana(hoy);
  return Array.from({ length: SEMANAS_DE_EFICIENCIA }, (_, i) =>
    sumarDias(actual, -7 * (SEMANAS_DE_EFICIENCIA - 1 - i)),
  );
}

function estaATiempo(etapa: EtapaDeServicio): boolean {
  return (
    etapa.estado === "COMPLETA" &&
    etapa.fechaReal !== undefined &&
    etapa.fechaReal <= etapa.fechaPlan
  );
}

function celda(
  servicios: readonly Pick<ServicioContratado, "etapas">[],
  semana: FechaISO,
  hoy: FechaISO,
): CeldaDeEficiencia {
  const domingo = sumarDias(semana, 6);
  const programadas = servicios
    .flatMap((s) => s.etapas)
    .filter((e) => e.fechaPlan >= semana && e.fechaPlan <= domingo && e.fechaPlan <= hoy);
  const aTiempo = programadas.filter(estaATiempo).length;
  return {
    semana,
    programadas: programadas.length,
    aTiempo,
    porcentaje: programadas.length > 0 ? aTiempo / programadas.length : null,
  };
}

function fila(
  clave: string,
  etiqueta: string,
  servicios: readonly Pick<ServicioContratado, "etapas">[],
  semanas: readonly FechaISO[],
  hoy: FechaISO,
  meta: number | null,
): FilaDeEficiencia {
  const celdas = semanas.map((semana) => celda(servicios, semana, hoy));
  const actual = celdas[celdas.length - 1].porcentaje;
  const anterior = celdas[celdas.length - 2].porcentaje;
  return {
    clave,
    etiqueta,
    celdas,
    delta: actual !== null && anterior !== null ? actual - anterior : null,
    meta,
  };
}

/**
 * La matriz de una pestaña: una fila por región con servicios en ella y, al
 * final, la fila «General» ponderada (Σ a tiempo ÷ Σ programadas). Con `zona`,
 * solo esa región y su «General». Sin servicios, vacía.
 */
export function matrizDeEficiencia(
  servicios: readonly ServicioContratado[],
  pestana: PestanaDeEficiencia,
  hoy: FechaISO,
  zona?: string,
): FilaDeEficiencia[] {
  const enPestana = servicios.filter(
    (s) => (pestana === "GENERAL" || s.linea === pestana) && (!zona || s.zona === zona),
  );
  if (enPestana.length === 0) return [];
  const semanas = semanasDeEficiencia(hoy);
  const meta = pestana === "GENERAL" ? META_GENERAL : META_POR_LINEA[pestana];
  const regiones = zonasDe(enPestana).map((region) =>
    fila(
      region,
      region,
      enPestana.filter((s) => s.zona === region),
      semanas,
      hoy,
      meta,
    ),
  );
  return [
    ...regiones,
    fila(CLAVE_FILA_GENERAL, "General", enPestana, semanas, hoy, null),
  ];
}

/** Verde si llega a la meta, ámbar hasta `MARGEN_AMBAR` debajo, rojo más abajo; neutro sin meta o sin dato. */
export function tonoDeCelda(porcentaje: number | null, meta: number | null): TonoChip {
  if (porcentaje === null || meta === null) return "neutro";
  // Tolerancia para que 0.75 cuente como «0.10 debajo» de 0.85 pese a los flotantes.
  const tolerancia = 1e-9;
  if (porcentaje + tolerancia >= meta) return "verde";
  return porcentaje + tolerancia >= meta - MARGEN_AMBAR ? "ambar" : "rojo";
}

/** Un Δ en fracción, en puntos porcentuales con un decimal: 0.052 → 5.2. */
export function puntosDeDelta(delta: number): number {
  return Math.round(delta * 1_000) / 10;
}

/** Nombre del CSV de la pestaña, sin extensión (la agrega la tabla). */
export function nombreDeArchivoDeEficiencia(
  pestana: PestanaDeEficiencia,
  hoy: FechaISO,
): string {
  return `eficiencia-semanal-${pestana.toLowerCase().replaceAll("_", "-")}-${hoy}`;
}
