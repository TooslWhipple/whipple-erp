import { describe, expect, it } from "vitest";

import type { EstadoDeResultados, SaldosIndicadores } from "./estados";
import {
  SIN_RECOMENDACIONES,
  cobroMedible,
  indicadoresFinancieros,
  liquidezDe,
  margenNetoDe,
  recomendaciones,
  variacion,
  type IndicadoresFinancieros,
} from "./indicadores";

/** Indicadores neutros: ningún umbral se cumple. */
const NEUTROS: IndicadoresFinancieros = {
  margenOperativo: 0.1,
  margenNeto: 0.08,
  razonCirculante: 2,
  pruebaAcida: 1.5,
  capitalDeTrabajo: 1000,
  rotacionCuentasPorCobrar: 8,
  diasCuentasPorCobrar: 45,
  rotacionInventarios: 4,
  diasInventario: 90,
  razonEndeudamiento: 0.4,
  razonDeuda: 0.7,
  coberturaIntereses: 5,
  roe: 0.15,
  roa: 0.08,
};

const niveles = (cambios: Partial<IndicadoresFinancieros>, utilidad = 100) =>
  recomendaciones({ ...NEUTROS, ...cambios }, utilidad).map((r) => r.nivel);

describe("indicadoresFinancieros", () => {
  const delMes: EstadoDeResultados = {
    ingresos: 1_000,
    costos: 600,
    gastos: 250,
    utilidad: 150,
    productosFinancieros: 50,
    gastosFinancieros: 30,
  };
  const de12: EstadoDeResultados = {
    ingresos: 12_000,
    costos: 7_200,
    gastos: 3_000,
    utilidad: 1_800,
    productosFinancieros: 300,
    gastosFinancieros: 200,
  };
  const saldos: SaldosIndicadores = {
    activoCirculante: 5_000,
    activoNoCirculante: 3_000,
    pasivoCortoPlazo: 2_000,
    pasivoLargoPlazo: 1_000,
    capital: 5_000,
    bancos: 1_500,
    clientes: 2_000,
    inventario: 800,
    anticiposProveedores: 100,
    pagosAnticipados: 100,
  };
  const indicadores = indicadoresFinancieros(delMes, de12, saldos);

  it("calcula los márgenes con el mes y sin los financieros en la operación", () => {
    // Utilidad de operación = 150 − 50 + 30 = 130; ingresos de operación = 950.
    expect(indicadores.margenOperativo).toBeCloseTo(130 / 950);
    expect(indicadores.margenNeto).toBeCloseTo(0.15);
  });

  it("calcula rotaciones, cobertura, ROE y ROA con los 12 meses", () => {
    expect(indicadores.rotacionCuentasPorCobrar).toBe(6);
    expect(indicadores.diasCuentasPorCobrar).toBeCloseTo(365 / 6);
    expect(indicadores.rotacionInventarios).toBe(9);
    expect(indicadores.coberturaIntereses).toBeCloseTo((1_800 - 300 + 200) / 200);
    expect(indicadores.roe).toBeCloseTo(0.36);
    expect(indicadores.roa).toBeCloseTo(1_800 / 8_000);
  });

  it("sin saldo de clientes positivo no mide los días de cobro: da cero y no es medible", () => {
    for (const clientes of [0, -50]) {
      const sinCobro = indicadoresFinancieros(delMes, de12, { ...saldos, clientes });
      expect(sinCobro.diasCuentasPorCobrar).toBe(0);
      expect(cobroMedible({ clientes })).toBe(false);
    }
    expect(cobroMedible({ clientes: 100 })).toBe(true);
  });

  it("calcula liquidez y endeudamiento con los saldos", () => {
    expect(indicadores.razonCirculante).toBe(2.5);
    expect(indicadores.pruebaAcida).toBe(2);
    expect(indicadores.capitalDeTrabajo).toBe(3_000);
    expect(indicadores.razonEndeudamiento).toBeCloseTo(3_000 / 8_000);
    expect(indicadores.razonDeuda).toBeCloseTo(0.6);
  });

  it("la liquidez y el margen neto sueltos dan lo mismo que el reporte completo", () => {
    expect(liquidezDe(saldos)).toEqual({
      razonCirculante: indicadores.razonCirculante,
      pruebaAcida: indicadores.pruebaAcida,
      capitalDeTrabajo: indicadores.capitalDeTrabajo,
    });
    expect(margenNetoDe(delMes)).toBe(indicadores.margenNeto);
  });

  it("sin pasivo de corto plazo ni ingresos los cocientes dan cero", () => {
    const sinPasivo = { ...saldos, pasivoCortoPlazo: 0 };
    expect(liquidezDe(sinPasivo)).toMatchObject({ razonCirculante: 0, pruebaAcida: 0 });
    expect(margenNetoDe({ utilidad: -10, ingresos: 0 })).toBe(0);
  });
});

describe("recomendaciones", () => {
  it("sin umbrales cumplidos da una sola: sin recomendaciones específicas", () => {
    expect(recomendaciones(NEUTROS, 100)).toEqual([
      { nivel: "POSITIVO", texto: SIN_RECOMENDACIONES },
    ]);
  });

  it("asigna el nivel de cada umbral", () => {
    expect(niveles({ razonCirculante: 1.2 })).toEqual(["ALERTA"]);
    expect(niveles({ razonCirculante: 3.5 })).toEqual(["SUGERENCIA"]);
    expect(niveles({ pruebaAcida: 0.8 })).toEqual(["ALERTA"]);
    expect(niveles({ margenNeto: 0.03 })).toEqual(["ALERTA"]);
    expect(niveles({ margenOperativo: 0.2 })).toEqual(["POSITIVO"]);
    expect(niveles({ razonEndeudamiento: 0.7 })).toEqual(["ALERTA"]);
    expect(niveles({ diasCuentasPorCobrar: 75 })).toEqual(["ALERTA"]);
    expect(niveles({ roe: 0.05 })).toEqual(["SUGERENCIA"]);
    expect(niveles({ roe: 0.3 })).toEqual(["POSITIVO"]);
    expect(niveles({ capitalDeTrabajo: -10 })).toEqual(["CRITICO"]);
  });

  it("con margen neto negativo sale solo la crítica del margen", () => {
    expect(niveles({ margenNeto: -0.02 })).toEqual(["CRITICO"]);
  });

  it("la utilidad negativa es alerta y apaga el margen operativo positivo", () => {
    expect(niveles({ margenOperativo: 0.2 }, -50)).toEqual(["ALERTA"]);
  });
});

describe("variacion", () => {
  it("da la absoluta y la porcentual como fracción", () => {
    expect(variacion(120, 100)).toEqual({ absoluta: 20, porcentual: 0.2 });
  });

  it("usa el valor absoluto del previo para no invertir el signo", () => {
    expect(variacion(50, -100)).toEqual({ absoluta: 150, porcentual: 1.5 });
  });

  it("da cero de porcentual con previo cero y todo cero sin previo", () => {
    expect(variacion(80, 0)).toEqual({ absoluta: 80, porcentual: 0 });
    expect(variacion(80, undefined)).toEqual({ absoluta: 0, porcentual: 0 });
  });
});
