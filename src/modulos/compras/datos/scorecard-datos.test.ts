import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { detalleDeScorecard, scorecardsDeProveedores } from "./scorecard-datos";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("scorecard con las semillas", () => {
  it("evalúa al menos 3 proveedores, de mayor a menor puntaje, con al menos dos niveles y puntajes de 0 a 100", async () => {
    const scorecards = await scorecardsDeProveedores(HOY);
    expect(scorecards.length).toBeGreaterThanOrEqual(3);
    const puntajes = scorecards.map((s) => s.score);
    expect(puntajes).toEqual([...puntajes].sort((a, b) => b - a));
    expect(new Set(scorecards.map((s) => s.nivel)).size).toBeGreaterThanOrEqual(2);
    for (const scorecard of scorecards) {
      expect(scorecard.score).toBeGreaterThanOrEqual(0);
      expect(scorecard.score).toBeLessThanOrEqual(100);
    }
  });

  it("prov-0004, el proveedor demo del portal, sale con scorecard calculado", async () => {
    const scorecard = (await scorecardsDeProveedores(HOY)).find(
      (s) => s.proveedorId === "prov-0004",
    );
    expect(scorecard?.ordenes).toBeGreaterThan(0);
    expect(scorecard?.piezasPedidas).toBeGreaterThan(0);
  });

  it("el detalle de un proveedor suma las piezas de su scorecard", async () => {
    const [primero] = await scorecardsDeProveedores(HOY);
    const detalle = await detalleDeScorecard(primero.proveedorId, HOY);
    expect(detalle.scorecard).toEqual(primero);
    const suma = (campo: "piezasPedidas" | "piezasRecibidas") =>
      detalle.filas.reduce((s, f) => s + f[campo], 0);
    expect(suma("piezasPedidas")).toBeCloseTo(primero.piezasPedidas, 6);
    expect(suma("piezasRecibidas")).toBeCloseTo(primero.piezasRecibidas, 6);
    expect(detalle.filas).toHaveLength(primero.ordenes);
  });
});
