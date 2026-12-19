import { describe, expect, it } from "vitest";

import type { ActividadDeAgenda } from "../dominio/agenda";
import {
  agruparPorCategoria,
  agruparPorPrioridad,
  conteoPorCategoria,
  enlaceDeActividad,
  filtrarPorCategoria,
  separarHechas,
} from "./agregados";

function actividad(
  clave: string,
  cambios: Partial<ActividadDeAgenda>,
): ActividadDeAgenda {
  return {
    clave,
    categoria: "ENTREGA",
    prioridad: "MEDIA",
    titulo: clave,
    detalle: "",
    porQue: "",
    fecha: "2026-12-07",
    ruta: "/ventas/pedidos",
    permiso: "ventas.pedidos.ver",
    solucion: "ventas-y-crm",
    ...cambios,
  };
}

const ACTIVIDADES = [
  actividad("ENTREGA:1", { prioridad: "MEDIA" }),
  actividad("SEGUIMIENTO:2", { categoria: "SEGUIMIENTO", prioridad: "BAJA" }),
  actividad("ENTREGA:3", { prioridad: "ALTA" }),
  actividad("RECOMPRA:4", {
    categoria: "RECOMPRA",
    prioridad: "ALTA",
    ruta: "/catalogos/cliente-360/cli-0004",
    permiso: "catalogos.cliente-360.ver",
    solucion: "cliente-360",
  }),
];

describe("agregados de la agenda", () => {
  it("agrupar por prioridad deja las ALTA primero y las hechas al final de su grupo", () => {
    const grupos = agruparPorPrioridad(ACTIVIDADES, new Set(["ENTREGA:3"]));
    expect(grupos.map((g) => g.clave)).toEqual(["ALTA", "MEDIA", "BAJA"]);
    expect(grupos[0].actividades.map((a) => a.clave)).toEqual([
      "RECOMPRA:4",
      "ENTREGA:3",
    ]);
  });

  it("por categoría respeta el filtro", () => {
    const filtradas = filtrarPorCategoria(ACTIVIDADES, "ENTREGA");
    expect(agruparPorCategoria(filtradas, new Set()).map((g) => g.clave)).toEqual([
      "ENTREGA",
    ]);
    expect(filtrarPorCategoria(ACTIVIDADES, "TODAS")).toHaveLength(4);
    expect(conteoPorCategoria(ACTIVIDADES)).toMatchObject({
      ENTREGA: 2,
      SEGUIMIENTO: 1,
      RECOMPRA: 1,
      COTIZACION: 0,
    });
  });

  it("sin la solución prendida o sin el permiso de la ruta no hay enlace", () => {
    const recompra = ACTIVIDADES[3];
    const todo = () => true;
    expect(enlaceDeActividad(recompra, ["ventas-y-crm"], todo)).toBeUndefined();
    expect(enlaceDeActividad(recompra, ["cliente-360"], todo)).toBe(
      "/catalogos/cliente-360/cli-0004",
    );
    expect(
      enlaceDeActividad(
        recompra,
        ["cliente-360"],
        (p) => p !== "catalogos.cliente-360.ver",
      ),
    ).toBeUndefined();
  });

  it("separar hechas de pendientes cuenta bien", () => {
    const { pendientes, hechas } = separarHechas(
      ACTIVIDADES,
      new Set(["ENTREGA:1", "RECOMPRA:4"]),
    );
    expect(pendientes).toHaveLength(2);
    expect(hechas.map((a) => a.clave)).toEqual(["ENTREGA:1", "RECOMPRA:4"]);
  });
});
