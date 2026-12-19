import { describe, expect, it } from "vitest";

import {
  esquemaReglas,
  formularioDeReglas,
  fraccionDePorcentaje,
  porcentajeDeFraccion,
  reglasPorOmision,
  type ReglasFormulario,
} from "./esquemas";

const VALIDAS: ReglasFormulario = {
  ventaMinimaFuncional: 180_000,
  cargasSociales: 32,
  costoPorKm: 2,
};

function errorDe(valores: Record<string, unknown>, campo: string): string | undefined {
  const resultado = esquemaReglas.safeParse(valores);
  return resultado.success
    ? undefined
    : resultado.error.issues.find((issue) => issue.path[0] === campo)?.message;
}

describe("esquema de las reglas del tablero por sucursal", () => {
  it("los valores de la captura son válidos", () => {
    expect(esquemaReglas.safeParse(VALIDAS).success).toBe(true);
  });

  it("la venta mínima en cero o negativa es inválida", () => {
    for (const ventaMinimaFuncional of [0, -1]) {
      expect(errorDe({ ...VALIDAS, ventaMinimaFuncional }, "ventaMinimaFuncional")).toBe(
        "La venta mínima funcional debe ser mayor a cero.",
      );
    }
  });

  it("el porcentaje de cargas sociales de 120 es inválido y el de 32 es válido", () => {
    expect(errorDe({ ...VALIDAS, cargasSociales: 120 }, "cargasSociales")).toBe(
      "Las cargas sociales van de 0 % a 100 %.",
    );
    expect(errorDe({ ...VALIDAS, cargasSociales: 32 }, "cargasSociales")).toBeUndefined();
  });

  it("el costo por km negativo o en cero es inválido", () => {
    for (const costoPorKm of [0, -2]) {
      expect(errorDe({ ...VALIDAS, costoPorKm }, "costoPorKm")).toBe(
        "El costo por km debe ser mayor a cero.",
      );
    }
  });

  it("un texto en lugar de número da «Escribe un número» y un vacío pide el campo", () => {
    expect(errorDe({ ...VALIDAS, costoPorKm: "dos" }, "costoPorKm")).toBe(
      "Escribe un número.",
    );
    expect(
      errorDe({ ...VALIDAS, ventaMinimaFuncional: "" }, "ventaMinimaFuncional"),
    ).toBe("Escribe la venta mínima funcional.");
  });

  it("la conversión de 32 %, 29 % y 7 % a fracción y de vuelta es exacta", () => {
    expect(fraccionDePorcentaje(32)).toBe(0.32);
    expect(fraccionDePorcentaje(29)).toBe(0.29);
    expect(fraccionDePorcentaje(7)).toBe(0.07);
    expect(porcentajeDeFraccion(0.29)).toBe(29);
    expect(porcentajeDeFraccion(0.07)).toBe(7);
    expect(porcentajeDeFraccion(fraccionDePorcentaje(32.5))).toBe(32.5);
    expect(
      formularioDeReglas({
        ventaMinimaFuncional: 1,
        cargasSociales: 0.29,
        costoPorKm: 2,
      }),
    ).toEqual({ ventaMinimaFuncional: 1, cargasSociales: 29, costoPorKm: 2 });
  });

  it("los valores por omisión son 180 000 de venta mínima, 32 % de cargas sociales y 2 por km", () => {
    expect(reglasPorOmision()).toEqual({
      ventaMinimaFuncional: 180_000,
      cargasSociales: 32,
      costoPorKm: 2,
    });
    expect(esquemaReglas.safeParse(reglasPorOmision()).success).toBe(true);
  });
});
