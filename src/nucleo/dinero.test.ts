import { describe, expect, it } from "vitest";

import { TASA_IVA, aPesos, redondearCentavos, sumar } from "./dinero";

describe("dinero", () => {
  it("redondea a centavos a la mitad lejos del cero", () => {
    expect(redondearCentavos(1.005)).toBe(1.01);
    expect(redondearCentavos(2.344)).toBe(2.34);
    expect(redondearCentavos(-1.005)).toBe(-1.01);
    expect(redondearCentavos(100 * TASA_IVA)).toBe(16);
  });

  it("suma sin el ruido de los flotantes", () => {
    expect(sumar([0.1, 0.2])).toBe(0.3);
    expect(sumar([1234.5, 0.25, -0.75])).toBe(1234);
    expect(sumar([])).toBe(0);
  });

  it("redondea una sola vez la suma, no cada sumando", () => {
    expect(sumar([0.333, 0.333, 0.334])).toBe(1);
    expect(sumar([0.004, 0.004])).toBe(0.01);
    expect(sumar([-0.005])).toBe(redondearCentavos(-0.005));
    expect(sumar([-0.005])).toBe(-0.01);
  });

  it("aPesos convierte USD, deja MXN y redondea a centavos", () => {
    expect(aPesos(100, "USD", 17.5)).toBe(1750);
    expect(aPesos(100, "MXN", 17.5)).toBe(100);
    expect(aPesos(0.005, "MXN", 1)).toBe(0.01);
    expect(aPesos(0, "USD", 17.5)).toBe(0);
  });
});
