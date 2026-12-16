import { describe, expect, it } from "vitest";

import type { CoberturaDeProducto } from "./cobertura";
import { unaAutorizacion, unaSolicitud } from "./fixtures";
import {
  errorDePartidas,
  errorParaOrdenar,
  estadoDeReposicion,
  importeDeReposicion,
  partidasSugeridas,
  sePuedeOrdenar,
} from "./reposicion";

function fila(parcial: Partial<CoberturaDeProducto>): CoberturaDeProducto {
  return {
    productoId: "prod-1",
    sucursalId: "suc-001",
    existencia: 10,
    enTransito: 0,
    consumoDiario: 2,
    dias: 5,
    nivel: "REPONER",
    sugerida: 50,
    ...parcial,
  };
}

describe("partidas sugeridas", () => {
  it("solo entran las filas a reponer con algo que pedir, de la menos a la más cubierta", () => {
    const filas = [
      fila({ productoId: "a", dias: 8 }),
      fila({ productoId: "b", dias: 2, sugerida: 20 }),
      fila({ productoId: "c", nivel: "VIGILAR", dias: 15 }),
      fila({ productoId: "d", dias: 4, sugerida: 0 }),
      fila({ productoId: "e", dias: 1, sucursalId: "suc-002" }),
    ];
    const partidas = partidasSugeridas(filas, "suc-001", [
      { id: "a", costo: 10 },
      { id: "b", costo: 25.5 },
      { id: "c", costo: 1 },
      { id: "d", costo: 1 },
      { id: "e", costo: 1 },
    ]);
    expect(partidas.map((p) => p.productoId)).toEqual(["b", "a"]);
    expect(partidas[0]).toMatchObject({ cantidad: 20, costoUnitario: 25.5 });
    expect(importeDeReposicion(partidas)).toBe(1_010);
  });
});

describe("validación de partidas", () => {
  it("rechaza dos partidas del mismo producto, cantidades no enteras y ninguna partida", () => {
    expect(
      errorDePartidas([
        { productoId: "a", cantidad: 1, costoUnitario: 1 },
        { productoId: "a", cantidad: 2, costoUnitario: 1 },
      ]),
    ).toMatch(/dos veces/);
    expect(
      errorDePartidas([{ productoId: "a", cantidad: 1.5, costoUnitario: 1 }]),
    ).toMatch(/entero/);
    expect(errorDePartidas([])).toMatch(/al menos/);
    expect(
      errorDePartidas([{ productoId: "a", cantidad: 3, costoUnitario: 0 }]),
    ).toBeNull();
  });
});

describe("estado de una solicitud", () => {
  it("se lee de su autorización vigente", () => {
    const solicitud = unaSolicitud();
    expect(estadoDeReposicion(solicitud, [unaAutorizacion()])).toBe("PENDIENTE");
    expect(
      estadoDeReposicion(solicitud, [unaAutorizacion({ estado: "AUTORIZADA" })]),
    ).toBe("AUTORIZADA");
    expect(sePuedeOrdenar(solicitud, [unaAutorizacion({ estado: "AUTORIZADA" })])).toBe(
      true,
    );
  });

  it("con orden ligada es ordenada aunque su autorización diga autorizada", () => {
    const solicitud = unaSolicitud({ ordenId: "oc-1" });
    const autorizada = [unaAutorizacion({ estado: "AUTORIZADA" })];
    expect(estadoDeReposicion(solicitud, autorizada)).toBe("ORDENADA");
    expect(sePuedeOrdenar(solicitud, autorizada)).toBe(false);
    expect(errorParaOrdenar(solicitud, autorizada)).toMatch(/ya tiene/);
  });

  it("una rechazada o cancelada no se puede ordenar", () => {
    for (const estado of ["RECHAZADA", "CANCELADA", "PENDIENTE"] as const) {
      const autorizaciones = [unaAutorizacion({ estado })];
      expect(sePuedeOrdenar(unaSolicitud(), autorizaciones)).toBe(false);
      expect(errorParaOrdenar(unaSolicitud(), autorizaciones)).not.toBeNull();
    }
  });
});
