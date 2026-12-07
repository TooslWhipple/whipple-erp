import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import { cotizarVacio, entradaDeCotizar, esquemaCotizar } from "./esquemas";

const PARTIDA = {
  numero: 1,
  descripcion: "Rodamiento",
  cantidad: 4,
  unidad: "PZA" as const,
  urgente: false,
  fechaRequerida: "2026-12-20",
};

function valida(cambios: Partial<ReturnType<typeof cotizarVacio>> = {}) {
  const base = cotizarVacio([PARTIDA]);
  return {
    ...base,
    lineas: [{ ...base.lineas[0], modelo: "6205-2RS", costoUnitario: 100 }],
    ...cambios,
  };
}

function errores(valores: unknown): string[] {
  const resultado = esquemaCotizar.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.message);
}

describe("esquemaCotizar", () => {
  it("acepta una cotización completa con margen de 25% e IVA de 16% por omisión", () => {
    expect(errores(valida())).toEqual([]);
    expect(cotizarVacio([PARTIDA]).margenPorcentaje).toBe(25);
    expect(cotizarVacio([PARTIDA]).ivaPorcentaje / 100).toBe(TASA_IVA);
  });

  it("rechaza un margen menor que 0", () => {
    expect(errores(valida({ margenPorcentaje: -1 }))).toContain(
      "El margen va de 0 a menos de 100%.",
    );
  });

  it("rechaza un margen de 100% o más", () => {
    expect(errores(valida({ margenPorcentaje: 100 }))).toContain(
      "El margen va de 0 a menos de 100%.",
    );
    expect(errores(valida({ margenPorcentaje: 150 }))).toContain(
      "El margen va de 0 a menos de 100%.",
    );
  });

  it("en USD exige un tipo de cambio mayor que cero", () => {
    expect(errores(valida({ moneda: "USD", tipoCambio: 0 }))).toContain(
      "El tipo de cambio debe ser mayor que cero.",
    );
  });

  it("exige el modelo y el costo de cada línea", () => {
    const base = cotizarVacio([PARTIDA]);
    expect(errores(base)).toEqual(
      expect.arrayContaining([
        "Escribe el modelo.",
        "Escribe el costo unitario; puede ser 0.",
      ]),
    );
  });

  it("convierte margen e IVA a fracción y pone tipo de cambio 1 en MXN", () => {
    const entrada = entradaDeCotizar("sol-1", valida({ tipoCambio: 18 }));
    expect(entrada).toMatchObject({ margen: 0.25, tasaIva: TASA_IVA, tipoCambio: 1 });
  });
});
