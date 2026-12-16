import type { IdSolucion } from "../modulos/soluciones";
import type { IdModulo, ManifiestoModulo } from "../modulos/tipos";
import type { FechaISO } from "../tipos";

import type { EjecucionTarea, TareaProgramada } from "./tipos";

/**
 * Las tareas que aún no corrieron solas en la fecha dada. Una ejecución manual
 * («Ejecutar ahora») no cuenta.
 */
export function tareasPendientes(
  tareas: readonly TareaProgramada[],
  ejecuciones: readonly EjecucionTarea[],
  hoy: FechaISO,
): TareaProgramada[] {
  const yaCorridas = new Set(
    ejecuciones.filter((e) => e.automatica && e.fecha === hoy).map((e) => e.clave),
  );
  return tareas.filter((tarea) => !yaCorridas.has(tarea.clave));
}

/**
 * Las tareas de los módulos activos, sin las de soluciones apagadas, ordenadas
 * por clave. Cada módulo carga las suyas con `import()` dinámico.
 */
export async function reunirTareas(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
  soluciones: readonly IdSolucion[],
): Promise<TareaProgramada[]> {
  const cargadas = await Promise.all(
    modulos
      .filter((modulo) => activos.includes(modulo.id))
      .map(async (modulo) => (modulo.tareas ? await modulo.tareas() : [])),
  );
  return cargadas
    .flat()
    .filter(
      (tarea) => tarea.solucion === undefined || soluciones.includes(tarea.solucion),
    )
    .sort((a, b) => a.clave.localeCompare(b.clave));
}
