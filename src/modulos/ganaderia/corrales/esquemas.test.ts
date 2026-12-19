import { describe, expect, it } from "vitest";

import { esquemaPesaje, formularioDePesaje } from "./esquemas";

const HOY = "2026-12-07";

describe("esquema del pesaje", () => {
  it("acepta un pesaje de rutina con fecha y peso", () => {
    const resultado = esquemaPesaje.safeParse({
      ...formularioDePesaje("RUTINA", HOY),
      pesoPromedio: 380,
    });
    expect(resultado.success).toBe(true);
  });

  it("exige el tipo", () => {
    const resultado = esquemaPesaje.safeParse({
      tipo: "",
      fecha: HOY,
      pesoPromedio: 380,
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0].message).toBe("Elige el tipo de pesaje.");
  });

  it("exige un peso mayor a cero y rechaza el vacío", () => {
    for (const pesoPromedio of [0, -5, Number.NaN]) {
      const resultado = esquemaPesaje.safeParse({
        tipo: "RUTINA",
        fecha: HOY,
        pesoPromedio,
      });
      expect(resultado.success).toBe(false);
    }
  });

  it("rechaza una fecha con formato inválido", () => {
    const resultado = esquemaPesaje.safeParse({
      tipo: "RUTINA",
      fecha: "07/12/2026",
      pesoPromedio: 380,
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0].message).toBe("Elige la fecha del pesaje.");
  });
});
