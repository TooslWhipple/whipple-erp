import { describe, expect, it } from "vitest";

import { avanceEsperado, etapaVecina, semaforoDesarrollo } from "./desarrollos";
import { crearDesarrollo } from "./fixtures";

/** Del 2026-01-01 al 2026-12-31 (364 días): el 2026-07-02 (día 182) se espera el 50%. */
const HOY = "2026-07-02";
const OBJETIVO = "2026-12-31";

describe("semáforo del desarrollo", () => {
  it("el avance esperado va en línea recta entre el inicio y la fecha objetivo", () => {
    expect(avanceEsperado(crearDesarrollo({ fechaObjetivo: OBJETIVO }), HOY)).toBe(50);
    expect(avanceEsperado(crearDesarrollo(), "2025-12-01")).toBe(0);
    expect(avanceEsperado(crearDesarrollo(), "2027-06-01")).toBe(100);
  });

  it("10 puntos abajo es verde, 20 amarillo, 30 rojo y ABIERTO verde", () => {
    const con = (avancePct: number) =>
      semaforoDesarrollo(crearDesarrollo({ avancePct, fechaObjetivo: OBJETIVO }), HOY);
    expect(con(40)).toBe("VERDE");
    expect(con(30)).toBe("AMARILLO");
    expect(con(20)).toBe("ROJO");
    expect(
      semaforoDesarrollo(crearDesarrollo({ avancePct: 0, etapa: "ABIERTO" }), HOY),
    ).toBe("VERDE");
  });

  it("con la fecha objetivo vencida y sin 100% de avance es rojo", () => {
    expect(semaforoDesarrollo(crearDesarrollo({ avancePct: 99 }), "2027-01-02")).toBe(
      "ROJO",
    );
    expect(semaforoDesarrollo(crearDesarrollo({ avancePct: 100 }), "2027-01-02")).toBe(
      "VERDE",
    );
  });

  it("mover de etapa avanza o retrocede una y se detiene en los extremos", () => {
    expect(etapaVecina("PERMISOS", 1)).toBe("CONSTRUCCION");
    expect(etapaVecina("PERMISOS", -1)).toBe("DUE_DILIGENCE");
    expect(etapaVecina("ABIERTO", 1)).toBeUndefined();
    expect(etapaVecina("PROSPECCION", -1)).toBeUndefined();
  });
});
