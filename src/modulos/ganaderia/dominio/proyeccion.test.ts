import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { unCiclo, unConsumo, unaLista, unPesaje } from "./fixtures";
import { consumoNormalPonderado, costoDeRacion } from "./parametros";
import {
  accionesSugeridas,
  entradaDeMargen,
  gdpReal,
  margenProyectado,
  pesoFinalProyectado,
  precisionDelModelo,
  sensibilidad,
  serieDeCurva,
  type EntradaDeMargen,
} from "./proyeccion";

const HOY = "2026-12-07";

const CICLO = unCiclo();

const REIMPLANTE = unPesaje({
  id: "psj-2",
  tipo: "REIMPLANTE",
  dia: 49,
  fecha: sumarDias(CICLO.inicio, 49),
  pesoPromedio: 372,
});

const ENTRADA: EntradaDeMargen = {
  cabezas: 100,
  pesoFinal: 560,
  precioVenta: 48,
  pesoOrigen: 320,
  precioCompra: 58,
  consumoPorCabezaDia: 12.5,
  dias: 198,
  costoRacion: 3.6,
};

const LISTAS = [
  unaLista({ id: "lpr-1", tipo: "VENTA", clase: "B", precioPorKilo: 48 }),
  unaLista({ id: "lpr-2", tipo: "MAIZ", clase: undefined, precioPorKilo: 3.3 }),
];

describe("proyección y reimplante", () => {
  it("un ciclo B de 198 días con peso inicial 296 proyecta 593 en v1", () => {
    const final = pesoFinalProyectado(CICLO, []);
    expect(final.actual).toBeCloseTo(593, 6);
    expect(final.antes).toBeCloseTo(593, 6);
    expect(final.version).toBe(1);
  });

  it("con reimplante de 372 en el día 49 la GDP real es 1.55 y el final sale de la recalculada", () => {
    const gdp = gdpReal(CICLO, [REIMPLANTE]);
    expect(gdp).toBeCloseTo(1.55, 2);
    const final = pesoFinalProyectado(CICLO, [REIMPLANTE]);
    expect(final.version).toBe(2);
    expect(final.actual).toBeCloseTo(372 + (76 / 49) * (198 - 49), 6);
    expect(final.antes).toBeCloseTo(593, 6);
  });

  it("un reimplante en el día 0 da GDP real indefinida", () => {
    expect(gdpReal(CICLO, [unPesaje({ tipo: "REIMPLANTE", dia: 0 })])).toBeUndefined();
  });

  it("sin reimplante la versión es 1 y no hay banda", () => {
    const filas = serieDeCurva(CICLO, [unPesaje({ dia: 30, pesoPromedio: 340 })]);
    expect(pesoFinalProyectado(CICLO, []).version).toBe(1);
    expect(
      filas.some((f) => f.bandaMinima !== undefined || f.recalculada !== undefined),
    ).toBe(false);
  });

  it("la serie trae una fila por día y la real llega hasta el último pesaje", () => {
    const rutina = unPesaje({ id: "psj-3", dia: 70, pesoPromedio: 405 });
    const filas = serieDeCurva(CICLO, [REIMPLANTE, rutina]);
    expect(filas).toHaveLength(199);
    expect(filas[49].real).toBe(372);
    expect(filas[70].real).toBe(405);
    expect(filas[0].real).toBe(296);
    expect(filas.slice(71).some((f) => "real" in f)).toBe(false);
    expect(filas[48].recalculada).toBeUndefined();
    expect(filas[49].recalculada).toBe(372);
    expect(filas[100].bandaMinima).toBeLessThan(filas[100].bandaMaxima ?? 0);
  });

  it("con dos pesajes el mismo día cuenta el último y ninguna fila trae NaN", () => {
    const filas = serieDeCurva(CICLO, [
      unPesaje({ id: "psj-4", dia: 20, pesoPromedio: 320 }),
      unPesaje({ id: "psj-5", dia: 20, pesoPromedio: 326 }),
    ]);
    expect(filas[20].real).toBe(326);
    expect(
      filas.some((f) =>
        Object.values(f).some((v) => typeof v === "number" && Number.isNaN(v)),
      ),
    ).toBe(false);
  });
});

describe("margen y sensibilidad", () => {
  it("un margen de 5.8 % en clase B trae las tres acciones y uno de 8 % ninguna", () => {
    expect(accionesSugeridas(0.058, "B")).toHaveLength(3);
    expect(accionesSugeridas(0.08, "B")).toEqual([]);
  });

  it("subir el precio de venta sube el margen y bajar el alimento sube la utilidad", () => {
    const efecto = sensibilidad(ENTRADA);
    expect(efecto.precioVentaMas5).toBeGreaterThan(0);
    expect(efecto.alimentoMenos5).toBeGreaterThan(0);
  });

  it("con menos cabezas vendidas baja el ingreso y no la compra", () => {
    const todas = margenProyectado(ENTRADA);
    const menos = margenProyectado({ ...ENTRADA, cabezasVendidas: 98 });
    expect(menos.ingreso).toBeLessThan(todas.ingreso);
    expect(menos.costo).toBe(todas.costo);
  });

  it("con ingreso cero el margen es cero", () => {
    expect(margenProyectado({ ...ENTRADA, precioVenta: 0 }).margen).toBe(0);
  });

  it("sin consumos registrados usa exactamente el normal ponderado", () => {
    const entrada = entradaDeMargen(CICLO, [], [], LISTAS, HOY);
    expect(entrada?.consumoPorCabezaDia).toBe(consumoNormalPonderado(198));
    expect(entrada?.costoRacion).toBe(costoDeRacion(3.3));
    expect(entrada?.precioVenta).toBe(48);
  });

  it("con consumos registrados los usa en sus días", () => {
    // Días 1 y 2 en adaptación (normal 10): 14 y 12 suman 6 kg sobre lo normal.
    const consumos = [
      unConsumo({ fecha: sumarDias(CICLO.inicio, 1), kgPorCabeza: 14 }),
      unConsumo({ id: "cdi-2", fecha: sumarDias(CICLO.inicio, 2), kgPorCabeza: 12 }),
    ];
    const entrada = entradaDeMargen(CICLO, [], consumos, LISTAS, HOY);
    expect(entrada?.consumoPorCabezaDia).toBeCloseTo(
      (consumoNormalPonderado(198) * 198 + 6) / 198,
      10,
    );
  });

  it("sin precio de venta de la clase o sin maíz devuelve indefinido", () => {
    expect(entradaDeMargen(CICLO, [], [], [LISTAS[1]], HOY)).toBeUndefined();
    expect(entradaDeMargen(CICLO, [], [], [LISTAS[0]], HOY)).toBeUndefined();
    const deOtraClase = unaLista({ id: "lpr-3", tipo: "VENTA", clase: "A" });
    expect(entradaDeMargen(CICLO, [], [], [deOtraClase, LISTAS[1]], HOY)).toBeUndefined();
  });
});

describe("precisión del modelo", () => {
  it("sin ciclos cerrados es nula", () => {
    expect(precisionDelModelo([], [])).toBeNull();
  });

  it("promedia la desviación de la curva original contra el reimplante real", () => {
    const cerrado = unCiclo({
      estado: "CERRADO",
      cierre: {
        fecha: HOY,
        cabezasEnRastro: 120,
        pesoFinal: 580,
        precioVentaPorKilo: 48,
        margenReal: 0.07,
        usuarioId: "usr-001",
      },
    });
    const esperado = 296 + 1.5 * 49;
    expect(precisionDelModelo([cerrado], [REIMPLANTE])).toBeCloseTo(
      Math.abs(372 - esperado) / esperado,
      10,
    );
  });
});
