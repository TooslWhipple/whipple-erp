import { describe, expect, it } from "vitest";

import {
  clabeVirtual,
  consecutivoDeClabe,
  digitoVerificadorClabe,
  esClabeValida,
  formatoClabe,
} from "./clabe";

describe("CLABE", () => {
  it("una CLABE conocida es válida", () => {
    expect(esClabeValida("032180000118359719")).toBe(true);
    expect(esClabeValida("002010077777777771")).toBe(true);
    expect(digitoVerificadorClabe("03218000011835971")).toBe(9);
  });

  it("clabeVirtual(1) es de STP, tiene 18 dígitos y es válida", () => {
    const clabe = clabeVirtual(1);
    expect(clabe.startsWith("646180")).toBe(true);
    expect(clabe).toHaveLength(18);
    expect(esClabeValida(clabe)).toBe(true);
    expect(consecutivoDeClabe(clabe)).toBe(1);
  });

  it("un dígito cambiado ya no es válida", () => {
    const clabe = clabeVirtual(12);
    const cambiada = `${clabe.slice(0, 10)}${(Number(clabe[10]) + 1) % 10}${clabe.slice(11)}`;
    expect(esClabeValida(cambiada)).toBe(false);
  });

  it("rechaza longitudes y caracteres que no son de una CLABE", () => {
    expect(esClabeValida("64618000000000001")).toBe(false);
    expect(esClabeValida("64618000000000001A")).toBe(false);
    expect(() => clabeVirtual(0)).toThrow();
    expect(() => clabeVirtual(1.5)).toThrow();
  });

  it("consecutivos distintos dan CLABE distintas y se leen agrupadas", () => {
    expect(clabeVirtual(2)).not.toBe(clabeVirtual(3));
    expect(consecutivoDeClabe("032180000118359719")).toBeUndefined();
    expect(formatoClabe(clabeVirtual(1))).toMatch(/^646 180 00000000001 \d$/);
  });
});
