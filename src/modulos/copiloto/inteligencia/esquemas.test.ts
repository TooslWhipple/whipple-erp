import { describe, expect, it } from "vitest";

import { SEGUIMIENTO_INICIAL, esquemaSeguimiento } from "./esquemas";

describe("formulario de seguimiento", () => {
  it("rechaza la nota vacía y la de cuatro letras tras recortar", () => {
    expect(esquemaSeguimiento.safeParse(SEGUIMIENTO_INICIAL).success).toBe(false);
    expect(esquemaSeguimiento.safeParse({ nota: "  abcd  " }).success).toBe(false);
  });

  it("acepta la de cinco y la entrega recortada", () => {
    expect(esquemaSeguimiento.parse({ nota: " abcde " })).toEqual({ nota: "abcde" });
  });
});
