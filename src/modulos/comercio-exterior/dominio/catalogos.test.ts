import { describe, expect, it } from "vitest";

import {
  ETIQUETA_TIPO_CONTENEDOR,
  NAVIERAS,
  PUERTOS_DE_DESTINO,
  PUERTOS_DE_ORIGEN,
  TIPOS_DE_CONTENEDOR,
} from "./catalogos";

function sinRepetidos(valores: readonly string[]): boolean {
  return new Set(valores).size === valores.length;
}

describe("catálogos fijos de comercio exterior", () => {
  it("ninguna lista repite un valor", () => {
    expect(sinRepetidos(NAVIERAS.map((n) => n.nombre))).toBe(true);
    expect(sinRepetidos(NAVIERAS.map((n) => n.prefijo))).toBe(true);
    expect(sinRepetidos(PUERTOS_DE_ORIGEN)).toBe(true);
    expect(sinRepetidos(PUERTOS_DE_DESTINO)).toBe(true);
    expect(sinRepetidos(TIPOS_DE_CONTENEDOR)).toBe(true);
  });

  it("trae los cinco puertos de destino en México", () => {
    expect([...PUERTOS_DE_DESTINO].sort()).toEqual(
      ["Altamira", "Lázaro Cárdenas", "Manzanillo", "Mazatlán", "Veracruz"].sort(),
    );
  });

  it("todo tipo de contenedor tiene etiqueta y cada prefijo de naviera es de cuatro letras", () => {
    for (const tipo of TIPOS_DE_CONTENEDOR) {
      expect(ETIQUETA_TIPO_CONTENEDOR[tipo], tipo).toBeTruthy();
    }
    for (const { prefijo } of NAVIERAS) {
      expect(prefijo).toMatch(/^[A-Z]{4}$/);
    }
  });
});
