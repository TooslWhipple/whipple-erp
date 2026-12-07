import { describe, expect, it } from "vitest";

import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "./rfc";

describe("rfc", () => {
  it("normaliza a mayúsculas sin espacios ni guiones", () => {
    expect(normalizarRfc(" cde-200115 ab3 ")).toBe("CDE200115AB3");
  });

  it("valida personas morales y físicas", () => {
    expect(esRfcValido("CDE200115AB3")).toBe(true);
    expect(esRfcValido("GOMA850312H45")).toBe(true);
    expect(esRfcValido("cde200115ab3")).toBe(true);
  });

  it("rechaza formas o fechas inválidas", () => {
    expect(esRfcValido("CD200115AB3")).toBe(false);
    expect(esRfcValido("CDE201315AB3")).toBe(false);
    expect(esRfcValido("CDE200100AB3")).toBe(false);
    expect(esRfcValido("")).toBe(false);
  });

  it("deduce el tipo de persona por la longitud", () => {
    expect(tipoPersonaDeRfc("CDE200115AB3")).toBe("MORAL");
    expect(tipoPersonaDeRfc("GOMA850312H45")).toBe("FISICA");
  });
});
