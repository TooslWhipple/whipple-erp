import { describe, expect, it } from "vitest";

import type { PrePropuesta } from "../dominio/licitaciones-de-venta";
import { MAXIMO_DE_NOTA, ajusteDe, esquemaAjuste, esquemaDescarte } from "./esquemas";

const PRE_PROPUESTA: PrePropuesta = {
  alcance: "Suministro de tubería",
  partidas: [
    { productoId: "prod-0001", cantidad: 10 },
    { productoId: "prod-0002", cantidad: 3 },
  ],
};

/** El primer error de cada ruta, como lo pinta el formulario. */
function errores(resultado: ReturnType<ReturnType<typeof esquemaAjuste>["safeParse"]>) {
  return resultado.success
    ? {}
    : Object.fromEntries(
        resultado.error.issues.map((i) => [i.path.join("."), i.message]),
      );
}

describe("esquema del ajuste", () => {
  const esquema = esquemaAjuste(PRE_PROPUESTA);

  it("acepta un ajuste válido", () => {
    expect(
      esquema.safeParse({ ...ajusteDe(PRE_PROPUESTA), cantidades: [12, 4] }).success,
    ).toBe(true);
  });

  it("rechaza el alcance vacío", () => {
    expect(
      errores(esquema.safeParse({ ...ajusteDe(PRE_PROPUESTA), alcance: "  " })),
    ).toEqual({
      alcance: "Escribe el alcance sugerido.",
    });
  });

  it("rechaza cantidades en cero, decimales o vacías en su partida", () => {
    expect(
      errores(esquema.safeParse({ ...ajusteDe(PRE_PROPUESTA), cantidades: [10, 0] })),
    ).toEqual({
      "cantidades.1": "La cantidad debe ser un número entero mayor que cero.",
    });
    expect(
      errores(esquema.safeParse({ ...ajusteDe(PRE_PROPUESTA), cantidades: [2.5, 3] })),
    ).toEqual({
      "cantidades.0": "La cantidad debe ser un número entero mayor que cero.",
    });
    expect(
      errores(
        esquema.safeParse({ ...ajusteDe(PRE_PROPUESTA), cantidades: [Number.NaN, 3] }),
      ),
    ).toEqual({
      "cantidades.0": "La cantidad debe ser un número entero mayor que cero.",
    });
  });

  it("rechaza una nota de más de 240 caracteres", () => {
    expect(
      esquema.safeParse({
        ...ajusteDe(PRE_PROPUESTA),
        notaDeAjuste: "x".repeat(MAXIMO_DE_NOTA + 1),
      }).success,
    ).toBe(false);
  });
});

describe("esquema del descarte", () => {
  it("rechaza un motivo de más de 240 caracteres y acepta uno válido", () => {
    expect(
      esquemaDescarte.safeParse({ motivo: "x".repeat(MAXIMO_DE_NOTA + 1) }).success,
    ).toBe(false);
    expect(
      esquemaDescarte.safeParse({ motivo: "x".repeat(MAXIMO_DE_NOTA) }).success,
    ).toBe(true);
    expect(esquemaDescarte.safeParse({ motivo: "Fuera de nuestra zona" }).success).toBe(
      true,
    );
  });
});
