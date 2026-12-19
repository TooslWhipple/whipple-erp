import type { EjecucionTarea, TareaProgramada } from "@/nucleo/programador";

/** Una tarea con su última ejecución; `cuando` es la fecha de esa ejecución o «Nunca». */
export interface FilaTarea {
  tarea: TareaProgramada;
  ultima: EjecucionTarea | undefined;
  cuando: string;
}

export const NUNCA = "Nunca";

/** La más reciente de las ejecuciones de la clave (por momento de creación; ante empate, por id). */
function masReciente(
  ejecuciones: readonly EjecucionTarea[],
  clave: string,
): EjecucionTarea | undefined {
  return ejecuciones
    .filter((e) => e.clave === clave)
    .reduce<EjecucionTarea | undefined>(
      (ganadora, actual) =>
        ganadora === undefined ||
        actual.creadoEn > ganadora.creadoEn ||
        (actual.creadoEn === ganadora.creadoEn && actual.id > ganadora.id)
          ? actual
          : ganadora,
      undefined,
    );
}

/** Cada tarea con su última ejecución, en el orden recibido; sin ejecuciones sale «Nunca». */
export function filasDeTareas(
  tareas: readonly TareaProgramada[],
  ejecuciones: readonly EjecucionTarea[],
): FilaTarea[] {
  return tareas.map((tarea) => {
    const ultima = masReciente(ejecuciones, tarea.clave);
    return { tarea, ultima, cuando: ultima ? ultima.fecha : NUNCA };
  });
}
