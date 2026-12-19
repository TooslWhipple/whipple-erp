import { estaEnTaller, type Activo } from "@/modulos/mantenimiento";
import {
  CLAVE_FILA_GENERAL,
  META_GENERAL,
  type FilaDeEficiencia,
  type GrupoDeTareas,
  type TareaDelTablero,
} from "@/modulos/tablero";
import type { Alerta } from "@/nucleo/alertas";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Reglas del copiloto de operación (decisión 7 del sub-plan 18). Los focos
 * rojos son las tareas del tablero operativo, en su mismo orden. Diseño
 * propio, por validar con Allan.
 */

/** Focos rojos que enseña una respuesta. */
export const MAXIMO_DE_FOCOS = 5;

/** Una tarea del tablero con el nombre de su módulo. */
export interface FocoRojo extends TareaDelTablero {
  modulo: string;
}

/** Las tareas más vencidas de todos los módulos, de la más a la menos vencida. */
export function focosRojos(grupos: readonly GrupoDeTareas[]): FocoRojo[] {
  return grupos
    .flatMap((grupo) => grupo.tareas.map((tarea) => ({ ...tarea, modulo: grupo.nombre })))
    .sort((a, b) => b.dias - a.dias || a.alerta.id.localeCompare(b.alerta.id))
    .slice(0, MAXIMO_DE_FOCOS);
}

/** Las alertas con fecha de hoy o de mañana. */
export function vencenPronto(alertas: readonly Alerta[], hoy: FechaISO): Alerta[] {
  return alertas.filter((alerta) => {
    const faltan = diasEntre(hoy, alerta.fecha);
    return faltan === 0 || faltan === 1;
  });
}

export interface DisponibilidadDeZona {
  zona: string;
  disponibles: number;
  operando: number;
  enTaller: number;
  total: number;
}

/** Cuántos equipos hay disponibles, operando y en taller en cada zona, en orden alfabético. */
export function disponibilidadPorZona(
  activos: readonly Pick<Activo, "zona" | "estatus">[],
): DisponibilidadDeZona[] {
  return [...new Set(activos.map((activo) => activo.zona))]
    .sort((a, b) => a.localeCompare(b))
    .map((zona) => {
      const deLaZona = activos.filter((activo) => activo.zona === zona);
      return {
        zona,
        disponibles: deLaZona.filter((a) => a.estatus === "DISPONIBLE").length,
        operando: deLaZona.filter((a) => a.estatus === "OPERANDO").length,
        enTaller: deLaZona.filter(estaEnTaller).length,
        total: deLaZona.length,
      };
    });
}

export interface EficienciaGeneral {
  /** El lunes de la última semana completa. */
  semana: FechaISO;
  porcentaje: number;
  /** Porcentaje menos `META_GENERAL`, en fracción. */
  diferencia: number;
  /** La región con menor porcentaje esa semana, si alguna tuvo etapas programadas. */
  peorRegion?: { etiqueta: string; porcentaje: number };
}

/**
 * La eficiencia de la última semana completa: la penúltima de la matriz,
 * porque la última es la semana en curso. `undefined` sin filas, sin la fila
 * general o si esa semana no tuvo etapas programadas.
 */
export function eficienciaGeneral(
  filas: readonly FilaDeEficiencia[],
): EficienciaGeneral | undefined {
  const general = filas.find((fila) => fila.clave === CLAVE_FILA_GENERAL)?.celdas.at(-2);
  if (!general || general.porcentaje === null) return undefined;
  const regiones = filas
    .filter((fila) => fila.clave !== CLAVE_FILA_GENERAL)
    .flatMap((fila) => {
      const porcentaje = fila.celdas.at(-2)?.porcentaje ?? null;
      return porcentaje === null ? [] : [{ etiqueta: fila.etiqueta, porcentaje }];
    })
    .sort((a, b) => a.porcentaje - b.porcentaje);
  return {
    semana: general.semana,
    porcentaje: general.porcentaje,
    diferencia: general.porcentaje - META_GENERAL,
    ...(regiones[0] ? { peorRegion: regiones[0] } : {}),
  };
}
