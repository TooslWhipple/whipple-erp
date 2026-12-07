import { sumar } from "@/nucleo/dinero";

import { margenEsperado, presupuestoTotal, valorContratado } from "../dominio/reglas";
import type { EstadoProyecto, Proyecto } from "../dominio/tipos";

export type FiltroEstado = "todos" | EstadoProyecto;

export function filtrarProyectos(
  proyectos: readonly Proyecto[],
  estado: FiltroEstado,
): Proyecto[] {
  return estado === "todos"
    ? [...proyectos]
    : proyectos.filter((proyecto) => proyecto.estado === estado);
}

/** Conteo para las pestañas de estado. */
export function conteoPorEstado(
  proyectos: readonly Proyecto[],
): Record<FiltroEstado, number> {
  const de = (estado: EstadoProyecto) =>
    proyectos.filter((proyecto) => proyecto.estado === estado).length;
  return {
    todos: proyectos.length,
    PLANEACION: de("PLANEACION"),
    EN_CURSO: de("EN_CURSO"),
    PAUSADO: de("PAUSADO"),
    TERMINADO: de("TERMINADO"),
    CANCELADO: de("CANCELADO"),
  };
}

export interface KpisProyectos {
  enCurso: number;
  /** Venta sin IVA de los proyectos en curso (`valorContratado`). */
  valorContratado: number;
  /** Presupuesto total de los proyectos en curso. */
  presupuestoEnCurso: number;
  /** Promedio simple del margen esperado de los proyectos en curso; `null` si no hay. */
  margenPromedio: number | null;
}

/** Indicadores de la lista: todos sobre los proyectos en curso, para que sean comparables. */
export function kpisProyectos(proyectos: readonly Proyecto[]): KpisProyectos {
  const enCurso = proyectos.filter((proyecto) => proyecto.estado === "EN_CURSO");
  return {
    enCurso: enCurso.length,
    valorContratado: valorContratado(proyectos),
    presupuestoEnCurso: sumar(enCurso.map(presupuestoTotal)),
    margenPromedio:
      enCurso.length === 0
        ? null
        : enCurso.reduce((suma, proyecto) => suma + margenEsperado(proyecto), 0) /
          enCurso.length,
  };
}
