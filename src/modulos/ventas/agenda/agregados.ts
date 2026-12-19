import type { IdSolucion } from "@/nucleo/modulos/soluciones";

import {
  CATEGORIAS_DE_AGENDA,
  PRIORIDADES_DE_AGENDA,
  type ActividadDeAgenda,
  type CategoriaDeAgenda,
  type PrioridadDeAgenda,
} from "../dominio/agenda";

export type FiltroCategoria = CategoriaDeAgenda | "TODAS";
export type VistaAgenda = "PRIORIDAD" | "CATEGORIA";

/** Un grupo de la agenda: sus pendientes primero y las hechas al final. */
export interface GrupoDeAgenda<T extends string> {
  clave: T;
  actividades: ActividadDeAgenda[];
}

export function filtrarPorCategoria(
  actividades: readonly ActividadDeAgenda[],
  filtro: FiltroCategoria,
): ActividadDeAgenda[] {
  return filtro === "TODAS"
    ? [...actividades]
    : actividades.filter((actividad) => actividad.categoria === filtro);
}

export function conteoPorCategoria(
  actividades: readonly ActividadDeAgenda[],
): Record<CategoriaDeAgenda, number> {
  const conteo = Object.fromEntries(CATEGORIAS_DE_AGENDA.map((c) => [c, 0])) as Record<
    CategoriaDeAgenda,
    number
  >;
  for (const actividad of actividades) {
    conteo[actividad.categoria] += 1;
  }
  return conteo;
}

/** Las pendientes en su orden y, al final, las hechas. */
export function separarHechas(
  actividades: readonly ActividadDeAgenda[],
  hechas: ReadonlySet<string>,
): { pendientes: ActividadDeAgenda[]; hechas: ActividadDeAgenda[] } {
  return {
    pendientes: actividades.filter((a) => !hechas.has(a.clave)),
    hechas: actividades.filter((a) => hechas.has(a.clave)),
  };
}

function agrupar<T extends string>(
  actividades: readonly ActividadDeAgenda[],
  hechas: ReadonlySet<string>,
  claves: readonly T[],
  claveDe: (actividad: ActividadDeAgenda) => T,
): GrupoDeAgenda<T>[] {
  return claves.flatMap((clave) => {
    const delGrupo = actividades.filter((a) => claveDe(a) === clave);
    const separadas = separarHechas(delGrupo, hechas);
    return delGrupo.length === 0
      ? []
      : [{ clave, actividades: [...separadas.pendientes, ...separadas.hechas] }];
  });
}

/** Grupos por prioridad (alta, media y baja), sin grupos vacíos. */
export function agruparPorPrioridad(
  actividades: readonly ActividadDeAgenda[],
  hechas: ReadonlySet<string>,
): GrupoDeAgenda<PrioridadDeAgenda>[] {
  return agrupar(actividades, hechas, PRIORIDADES_DE_AGENDA, (a) => a.prioridad);
}

/** Grupos por categoría, en el orden de las categorías, sin grupos vacíos. */
export function agruparPorCategoria(
  actividades: readonly ActividadDeAgenda[],
  hechas: ReadonlySet<string>,
): GrupoDeAgenda<CategoriaDeAgenda>[] {
  return agrupar(actividades, hechas, CATEGORIAS_DE_AGENDA, (a) => a.categoria);
}

/**
 * Adónde lleva «Abrir»: la ruta de la actividad, solo si su solución está
 * prendida y el usuario tiene el permiso de esa pantalla.
 */
export function enlaceDeActividad(
  actividad: ActividadDeAgenda,
  solucionesActivas: readonly IdSolucion[],
  puede: (permiso: string) => boolean,
): string | undefined {
  return solucionesActivas.includes(actividad.solucion) && puede(actividad.permiso)
    ? actividad.ruta
    : undefined;
}
