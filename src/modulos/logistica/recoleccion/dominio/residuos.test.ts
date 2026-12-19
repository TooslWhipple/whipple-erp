import { describe, expect, it } from "vitest";

import {
  CLASIFICACIONES,
  ETIQUETA_CLASIFICACION,
  FACTOR_CO2E_POR_TIPO,
  TIPOS_DE_RESIDUO,
  TIPO_DE_RESIDUO,
  co2eDe,
} from "./residuos";

describe("catálogo de residuos", () => {
  it("cada tipo tiene clasificación y su factor está entre 0.23 y 0.28", () => {
    expect(TIPOS_DE_RESIDUO).toHaveLength(7);
    for (const tipo of TIPOS_DE_RESIDUO) {
      expect(CLASIFICACIONES).toContain(tipo.clasificacion);
      expect(ETIQUETA_CLASIFICACION[tipo.clasificacion]).toBeTruthy();
      expect(tipo.factorCo2e).toBeGreaterThanOrEqual(0.23);
      expect(tipo.factorCo2e).toBeLessThanOrEqual(0.28);
    }
  });

  it("los factores del catálogo son los de FACTOR_CO2E_POR_TIPO y no hay ids repetidos", () => {
    const ids = TIPOS_DE_RESIDUO.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(new Set(Object.keys(FACTOR_CO2E_POR_TIPO)));
    for (const tipo of TIPOS_DE_RESIDUO) {
      expect(tipo.factorCo2e).toBe(FACTOR_CO2E_POR_TIPO[tipo.id]);
      expect(TIPO_DE_RESIDUO[tipo.id]).toBe(tipo);
    }
  });

  it("separa manejo especial (cuatro) de peligrosos (tres)", () => {
    expect(TIPO_DE_RESIDUO.carton.clasificacion).toBe("MANEJO_ESPECIAL");
    expect(TIPO_DE_RESIDUO.solventes.clasificacion).toBe("PELIGROSO");
    const peligrosos = TIPOS_DE_RESIDUO.filter((t) => t.clasificacion === "PELIGROSO");
    expect(peligrosos.map((t) => t.id)).toEqual(["aceite-usado", "solventes", "estopas"]);
  });
});

describe("co2eDe", () => {
  it("100 kg de cartón y 50 de plástico dan 37 kg de CO2e", () => {
    expect(
      co2eDe([
        { tipo: "carton", kg: 100 },
        { tipo: "plastico", kg: 50 },
      ]),
    ).toBe(37);
  });

  it("sin partidas el CO2e es 0", () => {
    expect(co2eDe([])).toBe(0);
  });

  it("redondea a centavos", () => {
    expect(co2eDe([{ tipo: "basura", kg: 0.333 }])).toBe(0.08);
  });
});
