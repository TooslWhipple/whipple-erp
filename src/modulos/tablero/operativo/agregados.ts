import type { Alerta, SeveridadAlerta } from "@/nucleo/alertas/tipos";
import { diasEntre } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import type { IdModulo, ManifiestoModulo } from "@/nucleo/modulos/tipos";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Tablero operativo (decisiones 2 y 3 del sub-plan 17 del catálogo 88): las
 * «tareas urgentes» son las alertas urgentes y en atención que ya filtró la
 * bandeja, agrupadas por módulo y ordenadas de la más vencida a la menos. El
 * vencimiento se cuenta con `Alerta.fecha` contra hoy (diseño propio, por
 * validar con Allan).
 */

/** Severidades que cuentan como tarea del tablero; las informativas no. */
export const SEVERIDADES_DE_TAREA: readonly SeveridadAlerta[] = ["URGENTE", "ATENCION"];

/** Una alerta del tablero con sus días de vencimiento (positivo: vencida; negativo: por vencer). */
export interface TareaDelTablero {
  alerta: Alerta;
  dias: number;
  etiqueta: string;
}

export interface GrupoDeTareas {
  modulo: IdModulo;
  nombre: string;
  /** De la más vencida a la menos. */
  tareas: TareaDelTablero[];
}

export interface ResumenDeTareas {
  urgentes: number;
  atencion: number;
  /** Días de vencimiento de la tarea más antigua, o `null` sin tareas. */
  masAntigua: number | null;
  /** Todas las alertas visibles, de cualquier severidad. */
  total: number;
}

/** «Vencida hace 13 d», «Vence hoy» o «Vence en 3 d», por los días de vencimiento. */
export function etiquetaDeDias(dias: number): string {
  if (dias > 0) return `Vencida hace ${formatNumero(dias)} d`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${formatNumero(-dias)} d`;
}

/** Etiqueta de vencimiento de una fecha contra hoy. */
export function etiquetaDeVencimiento(fecha: FechaISO, hoy: FechaISO): string {
  return etiquetaDeDias(diasEntre(fecha, hoy));
}

function esTareaDelTablero(alerta: Pick<Alerta, "severidad">): boolean {
  return SEVERIDADES_DE_TAREA.includes(alerta.severidad);
}

/** La más vencida primero; dos de la misma fecha, por id para que el orden sea estable. */
function porVencimiento(a: TareaDelTablero, b: TareaDelTablero): number {
  return b.dias - a.dias || a.alerta.id.localeCompare(b.alerta.id);
}

/**
 * Las alertas urgentes y en atención agrupadas por módulo, con el nombre del
 * manifiesto. Dentro del grupo, de la más vencida a la menos; los grupos, por
 * su tarea más vencida y, a la par, por id de módulo.
 */
export function tareasDelTablero(
  alertas: readonly Alerta[],
  hoy: FechaISO,
  modulos: readonly Pick<ManifiestoModulo, "id" | "nombre">[],
): GrupoDeTareas[] {
  const porModulo = new Map<IdModulo, TareaDelTablero[]>();
  for (const alerta of alertas.filter(esTareaDelTablero)) {
    const dias = diasEntre(alerta.fecha, hoy);
    porModulo.set(alerta.modulo, [
      ...(porModulo.get(alerta.modulo) ?? []),
      { alerta, dias, etiqueta: etiquetaDeDias(dias) },
    ]);
  }
  return [...porModulo.entries()]
    .map(([modulo, tareas]) => ({
      modulo,
      nombre: modulos.find((m) => m.id === modulo)?.nombre ?? modulo,
      tareas: [...tareas].sort(porVencimiento),
    }))
    .sort(
      (a, b) =>
        porVencimiento(a.tareas[0], b.tareas[0]) || a.modulo.localeCompare(b.modulo),
    );
}

/** Cuántas urgentes y en atención hay, la más antigua y el total de visibles. */
export function resumenDeTareas(
  grupos: readonly GrupoDeTareas[],
  todasLasVisibles: readonly Alerta[],
): ResumenDeTareas {
  const tareas = grupos.flatMap((grupo) => grupo.tareas);
  return {
    urgentes: tareas.filter((t) => t.alerta.severidad === "URGENTE").length,
    atencion: tareas.filter((t) => t.alerta.severidad === "ATENCION").length,
    masAntigua: tareas.length === 0 ? null : Math.max(...tareas.map((t) => t.dias)),
    total: todasLasVisibles.length,
  };
}
