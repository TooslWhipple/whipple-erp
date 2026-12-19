import { describe, expect, it } from "vitest";

import {
  esquemaLineaDeCosto,
  formularioDeLinea,
  tipoDeCambioAlCambiarMoneda,
  type LineaFormulario,
} from "./esquemas";

function errores(valores: LineaFormulario): Record<string, string> {
  const resultado = esquemaLineaDeCosto.safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    resultado.error.issues.map((i) => [i.path.join("."), i.message]),
  );
}

describe("esquema de la línea de costo", () => {
  it("una línea en dólares con tipo de cambio 18.5 pasa", () => {
    expect(
      esquemaLineaDeCosto.safeParse({
        moneda: "USD",
        tipoCambio: 18.5,
        presupuesto: 3_200,
        real: 3_450,
      }).success,
    ).toBe(true);
  });

  it("un monto negativo se rechaza con su mensaje", () => {
    expect(errores({ moneda: "MXN", tipoCambio: 1, presupuesto: -1 })).toEqual({
      presupuesto: "El presupuesto no puede ser negativo.",
    });
    expect(errores({ moneda: "MXN", tipoCambio: 1, presupuesto: 10, real: -5 })).toEqual({
      real: "El costo real no puede ser negativo.",
    });
  });

  it("un tipo de cambio en cero o distinto de 1 en pesos se rechaza con su mensaje", () => {
    expect(errores({ moneda: "USD", tipoCambio: 0, presupuesto: 10 })).toEqual({
      tipoCambio: "El tipo de cambio debe ser mayor que cero.",
    });
    expect(errores({ moneda: "MXN", tipoCambio: 17, presupuesto: 10 })).toEqual({
      tipoCambio: "Una línea en pesos lleva tipo de cambio 1.",
    });
  });

  it("un presupuesto vacío pide capturarlo", () => {
    expect(errores(formularioDeLinea(undefined))).toEqual({
      presupuesto: "Escribe el presupuesto.",
    });
  });

  it("al pasar a dólares propone el tipo de cambio de omisión y en pesos vuelve a 1", () => {
    expect(tipoDeCambioAlCambiarMoneda("USD", 1)).toBe(18.5);
    expect(tipoDeCambioAlCambiarMoneda("USD", 19.1)).toBe(19.1);
    expect(tipoDeCambioAlCambiarMoneda("MXN", 19.1)).toBe(1);
  });
});
