import { Circle } from "lucide-react";
import { describe, expect, it } from "vitest";

import type { IdModulo, ManifiestoModulo } from "../modulos/tipos";

import { reunirTareas, tareasPendientes } from "./pendientes";
import type { EjecucionTarea, TareaProgramada } from "./tipos";

function tarea(clave: string, extra: Partial<TareaProgramada> = {}): TareaProgramada {
  return {
    clave,
    etiqueta: clave,
    modulo: "finanzas",
    ejecutar: async () => "ok",
    ...extra,
  };
}

function ejecucion(clave: string, fecha: string, automatica: boolean): EjecucionTarea {
  return {
    id: `eje-${clave}-${fecha}-${automatica}`,
    creadoEn: "2026-12-07T10:00:00-06:00",
    actualizadoEn: "2026-12-07T10:00:00-06:00",
    clave,
    fecha,
    resumen: "",
    automatica,
  };
}

function modulo(
  id: IdModulo,
  tareas?: () => Promise<readonly TareaProgramada[]>,
): ManifiestoModulo {
  return {
    id,
    nombre: id,
    descripcion: "",
    icono: Circle,
    area: "Plataforma",
    esencial: false,
    requiere: [],
    navegacion: [],
    recursos: [],
    soluciones: [],
    ...(tareas ? { tareas } : {}),
  };
}

describe("tareasPendientes", () => {
  const tareas = [tarea("finanzas.a"), tarea("finanzas.b")];

  it("descarta las que ya corrieron solas hoy", () => {
    const pendientes = tareasPendientes(
      tareas,
      [ejecucion("finanzas.a", "2026-12-07", true)],
      "2026-12-07",
    );
    expect(pendientes.map((t) => t.clave)).toEqual(["finanzas.b"]);
  });

  it("un «Ejecutar ahora» de hoy no la descarta", () => {
    const pendientes = tareasPendientes(
      tareas,
      [ejecucion("finanzas.a", "2026-12-07", false)],
      "2026-12-07",
    );
    expect(pendientes).toHaveLength(2);
  });

  it("una ejecución de otro día no la descarta", () => {
    expect(
      tareasPendientes(
        tareas,
        [ejecucion("finanzas.a", "2026-12-06", true)],
        "2026-12-07",
      ),
    ).toHaveLength(2);
  });
});

describe("reunirTareas", () => {
  it("ordena por clave, omite módulos apagados y tareas de soluciones apagadas", async () => {
    const modulos = [
      modulo("finanzas", async () => [
        tarea("finanzas.z"),
        tarea("finanzas.m", { solucion: "buzon-sat" }),
        tarea("finanzas.a", { solucion: "cuentas-por-cobrar-y-pagar" }),
      ]),
      modulo("ventas", async () => [tarea("ventas.b")]),
      modulo("compras"),
    ];
    const tareas = await reunirTareas(
      modulos,
      ["finanzas", "compras"],
      ["cuentas-por-cobrar-y-pagar"],
    );
    expect(tareas.map((t) => t.clave)).toEqual(["finanzas.a", "finanzas.z"]);
  });
});
