import { describe, expect, it } from "vitest";

import { esquemaDeCierre, esquemaDeNota } from "./esquemas";

const CIERRE = { cabezasEnRastro: 100, pesoFinal: 590, precioVenta: 50, comentario: "" };

describe("esquemas del cierre de ciclo", () => {
  it("la nota es obligatoria y admite hasta 200 caracteres sin contar los espacios a los lados", () => {
    expect(esquemaDeNota.safeParse("").success).toBe(false);
    expect(esquemaDeNota.safeParse("    ").success).toBe(false);
    expect(esquemaDeNota.safeParse("x".repeat(201)).success).toBe(false);
    expect(esquemaDeNota.safeParse(`  ${"x".repeat(200)}  `).data).toBe("x".repeat(200));
  });

  it("esquemaDeCierre(100) rechaza 101 y 1.5 cabezas y acepta 0 y 100", () => {
    const esquema = esquemaDeCierre(100);
    for (const cabezasEnRastro of [101, 1.5, -1, Number.NaN]) {
      expect(esquema.safeParse({ ...CIERRE, cabezasEnRastro }).success).toBe(false);
    }
    for (const cabezasEnRastro of [0, 100]) {
      expect(esquema.safeParse({ ...CIERRE, cabezasEnRastro }).success).toBe(true);
    }
  });

  it("exige peso final y precio mayores a cero", () => {
    const esquema = esquemaDeCierre(100);
    for (const valor of [0, -1, Number.NaN]) {
      expect(esquema.safeParse({ ...CIERRE, pesoFinal: valor }).success).toBe(false);
      expect(esquema.safeParse({ ...CIERRE, precioVenta: valor }).success).toBe(false);
    }
  });

  it("el comentario es opcional y se recorta", () => {
    const esquema = esquemaDeCierre(100);
    expect(
      esquema.safeParse({ ...CIERRE, comentario: "  Baja en rastro.  " }).data
        ?.comentario,
    ).toBe("Baja en rastro.");
    expect(esquema.safeParse({ ...CIERRE, comentario: "x".repeat(301) }).success).toBe(
      false,
    );
  });
});
