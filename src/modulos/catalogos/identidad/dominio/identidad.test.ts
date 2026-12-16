import { describe, expect, it } from "vitest";

import { identidadVerificada, siguienteUni } from "./identidad";

describe("siguienteUni", () => {
  it("suma uno al mayor consecutivo", () => {
    expect(siguienteUni(["UNI-000009"])).toBe("UNI-000010");
    expect(siguienteUni(["UNI-000002", "UNI-000011", "UNI-000004"])).toBe("UNI-000012");
  });

  it("sin consecutivos arranca en uno", () => {
    expect(siguienteUni([])).toBe("UNI-000001");
  });
});

describe("identidadVerificada", () => {
  it("con RFC válido y sin cruces está verificada", () => {
    expect(identidadVerificada({ rfc: "GDE200101AB1" }, false)).toBe(true);
  });

  it("no está verificada con un cruce por revisar", () => {
    expect(identidadVerificada({ rfc: "GDE200101AB1" }, true)).toBe(false);
  });

  it("no está verificada con un RFC inválido o genérico", () => {
    expect(identidadVerificada({ rfc: "NO-ES-RFC" }, false)).toBe(false);
    expect(identidadVerificada({ rfc: "XAXX010101000" }, false)).toBe(false);
  });
});
