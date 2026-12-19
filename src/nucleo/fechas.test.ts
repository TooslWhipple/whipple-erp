import { describe, expect, it } from "vitest";

import {
  ahora,
  anioDe,
  diasEntre,
  finDeMes,
  hoy,
  inicioDeMes,
  lunesDeSemana,
  menorFecha,
  mesDe,
  mesesDelPeriodo,
  sumarDias,
  sumarDiasHabiles,
  sumarMeses,
} from "./fechas";

describe("fechas", () => {
  it("sumarDiasHabiles salta sábado y domingo", () => {
    // 2026-12-04 es viernes.
    expect(sumarDiasHabiles("2026-12-04", 1)).toBe("2026-12-07");
    expect(sumarDiasHabiles("2026-12-04", 5)).toBe("2026-12-11");
    expect(sumarDiasHabiles("2026-12-07", -1)).toBe("2026-12-04");
    expect(sumarDiasHabiles("2026-12-05", 0)).toBe("2026-12-05");
  });

  it("finDeMes acierta en febrero bisiesto", () => {
    expect(finDeMes("2028-02-10")).toBe("2028-02-29");
    expect(finDeMes("2026-02-10")).toBe("2026-02-28");
    expect(finDeMes("2026-12-06")).toBe("2026-12-31");
  });

  it("diasEntre es negativo cuando la fecha final es anterior", () => {
    expect(diasEntre("2026-12-06", "2026-12-01")).toBe(-5);
    expect(diasEntre("2026-12-01", "2026-12-06")).toBe(5);
    expect(diasEntre("2026-03-01", "2026-03-31")).toBe(30);
  });

  it("menorFecha da la más temprana sin importar el orden", () => {
    expect(menorFecha("2026-12-06", "2026-11-30")).toBe("2026-11-30");
    expect(menorFecha("2026-01-31", "2026-02-01")).toBe("2026-01-31");
    expect(menorFecha("2026-12-06", "2026-12-06")).toBe("2026-12-06");
  });

  it("lunesDeSemana: un domingo da el lunes anterior y un lunes se devuelve a sí mismo", () => {
    expect(lunesDeSemana("2026-12-06")).toBe("2026-11-30");
    expect(lunesDeSemana("2026-12-07")).toBe("2026-12-07");
    expect(lunesDeSemana("2026-12-10")).toBe("2026-12-07");
  });

  it("suma días y meses recortando al último día", () => {
    expect(sumarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(sumarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(sumarMeses("2026-12-15", -12)).toBe("2025-12-15");
    expect(sumarMeses("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("mesDe e inicioDeMes", () => {
    expect(mesDe("2026-12-06")).toBe("2026-12");
    expect(inicioDeMes("2026-12-06")).toBe("2026-12-01");
  });

  it("mesesDelPeriodo da los meses que toca el periodo, cruzando de año", () => {
    expect(mesesDelPeriodo("2026-11-20", "2027-02-03")).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(mesesDelPeriodo("2026-12-06", "2026-12-31")).toEqual(["2026-12"]);
    expect(mesesDelPeriodo("2027-01-01", "2026-12-31")).toEqual([]);
  });

  it("anioDe da el año como número", () => {
    expect(anioDe("2026-12-06")).toBe(2026);
    expect(anioDe("2027-01-01")).toBe(2027);
  });

  it("hoy y ahora tienen la forma esperada", () => {
    expect(hoy()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ahora()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    expect(ahora().slice(0, 10)).toBe(hoy());
  });
});
