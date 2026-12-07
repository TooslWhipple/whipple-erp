import { describe, expect, it } from "vitest";

import { numeroCapturado } from "./numeros";

describe("numeroCapturado", () => {
  it("deja pasar un número válido", () => {
    expect(numeroCapturado(12.5)).toBe(12.5);
    expect(numeroCapturado(0)).toBe(0);
  });

  it("un campo vacío o inválido cuenta como cero", () => {
    expect(numeroCapturado(Number.NaN)).toBe(0);
    expect(numeroCapturado(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
