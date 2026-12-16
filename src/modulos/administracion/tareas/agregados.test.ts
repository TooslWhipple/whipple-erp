import { describe, expect, it } from "vitest";

import type { EjecucionTarea, TareaProgramada } from "@/nucleo/programador";

import { filasDeTareas } from "./agregados";

function tarea(clave: string): TareaProgramada {
  return { clave, etiqueta: clave, modulo: "finanzas", ejecutar: async () => "ok" };
}

function ejecucion(
  id: string,
  clave: string,
  fecha: string,
  creadoEn: string,
): EjecucionTarea {
  return {
    id,
    clave,
    fecha,
    creadoEn,
    actualizadoEn: creadoEn,
    resumen: id,
    automatica: true,
  };
}

describe("filasDeTareas", () => {
  it("cada tarea sale con su última ejecución", () => {
    const filas = filasDeTareas(
      [tarea("finanzas.a"), tarea("finanzas.b")],
      [
        ejecucion("eje-0001", "finanzas.a", "2026-12-05", "2026-12-05T08:00:00-06:00"),
        ejecucion("eje-0002", "finanzas.a", "2026-12-07", "2026-12-07T08:00:00-06:00"),
        ejecucion("eje-0003", "finanzas.b", "2026-12-06", "2026-12-06T08:00:00-06:00"),
      ],
    );
    expect(filas.map((f) => [f.tarea.clave, f.ultima?.id, f.cuando])).toEqual([
      ["finanzas.a", "eje-0002", "2026-12-07"],
      ["finanzas.b", "eje-0003", "2026-12-06"],
    ]);
  });

  it("sin ejecuciones sale «Nunca»", () => {
    const [fila] = filasDeTareas([tarea("finanzas.a")], []);
    expect(fila.cuando).toBe("Nunca");
    expect(fila.ultima).toBeUndefined();
  });
});
