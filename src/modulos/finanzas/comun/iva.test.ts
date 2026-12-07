import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import { MODO_MONTO_FIJO, OPCIONES_IVA, ivaSegunModo, modoIvaDeCuenta } from "./iva";

describe("modos de IVA", () => {
  it("ofrece 16%, 8%, 0% y monto fijo, en ese orden", () => {
    expect(OPCIONES_IVA.map((o) => o.etiqueta)).toEqual([
      "16%",
      "8%",
      "0%",
      "Monto fijo",
    ]);
  });

  it("deduce el modo del monto guardado al centavo", () => {
    expect(modoIvaDeCuenta(1234.56, 197.53)).toBe(String(TASA_IVA));
    expect(modoIvaDeCuenta(1000, 80)).toBe("0.08");
    expect(modoIvaDeCuenta(1000, 0)).toBe("0");
    expect(modoIvaDeCuenta(1000, 150)).toBe(MODO_MONTO_FIJO);
  });

  it("calcula el IVA según el modo", () => {
    expect(ivaSegunModo(1000, String(TASA_IVA), 0)).toBe(160);
    expect(ivaSegunModo(1000, MODO_MONTO_FIJO, 99.999)).toBe(100);
  });
});
