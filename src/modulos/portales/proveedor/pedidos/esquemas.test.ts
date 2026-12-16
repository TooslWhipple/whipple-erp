import { describe, expect, it } from "vitest";

import { avisoDeFormulario, esquemaAvisoDelPortal } from "./esquemas";

describe("formulario del aviso del proveedor", () => {
  it("exige un texto de al menos tres caracteres", () => {
    const corto = esquemaAvisoDelPortal.safeParse({ texto: " ok ", etapa: "", eta: "" });
    expect(corto.success).toBe(false);
  });

  it("rechaza una fecha estimada con formato inválido", () => {
    const invalida = esquemaAvisoDelPortal.safeParse({
      texto: "Sale mañana",
      etapa: "",
      eta: "24/12/2026",
    });
    expect(invalida.success).toBe(false);
  });

  it("acepta un aviso solo con texto y lo entrega sin etapa ni fecha", () => {
    const resultado = esquemaAvisoDelPortal.safeParse({
      texto: "  Seguimos en tiempo  ",
      etapa: "",
      eta: "",
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(avisoDeFormulario(resultado.data)).toEqual({ texto: "Seguimos en tiempo" });
    }
  });

  it("entrega la etapa y la fecha estimada cuando vienen", () => {
    const resultado = esquemaAvisoDelPortal.parse({
      texto: "Ya va en camino",
      etapa: "EN_TRANSITO",
      eta: "2026-12-24",
    });
    expect(avisoDeFormulario(resultado)).toEqual({
      texto: "Ya va en camino",
      etapa: "EN_TRANSITO",
      eta: "2026-12-24",
    });
  });
});
