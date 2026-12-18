import { describe, expect, it } from "vitest";

import { esEnteroEntre, promedio } from "./numeros";

describe("números", () => {
  it("esEnteroEntre incluye los extremos y rechaza fracciones, fuera de rango y sin valor", () => {
    expect(esEnteroEntre(1, 1, 31)).toBe(true);
    expect(esEnteroEntre(31, 1, 31)).toBe(true);
    expect(esEnteroEntre(0, 1, 31)).toBe(false);
    expect(esEnteroEntre(32, 1, 31)).toBe(false);
    expect(esEnteroEntre(2.5, 1, 31)).toBe(false);
    expect(esEnteroEntre(Number.NaN, 1, 31)).toBe(false);
    expect(esEnteroEntre(undefined, 1, 31)).toBe(false);
  });

  it("promedio es la media aritmética y vale 0 sin valores", () => {
    expect(promedio([2, 4, 9])).toBe(5);
    expect(promedio([1.5])).toBe(1.5);
    expect(promedio([])).toBe(0);
  });
});
