import { describe, expect, it } from "vitest";

import {
  alertaTiempoEnAuto,
  costoDeTraslado,
  litrosDeTraslado,
  resumenDeGasolina,
  tiempoEnAuto,
  validarParametros,
  ventaPorPesoDeGasolina,
} from "./traslados";

const PARAMETROS = {
  costoPorKm: 2,
  rendimientoKmPorLitro: 11,
  presupuestoGasolinaMes: 1500,
  topeGasolinaMes: 1900,
};

describe("costo y litros", () => {
  it("78.3 km a $2 y 11 km/l cuestan $156.60 y gastan 7.1 litros", () => {
    expect(costoDeTraslado(78.3, PARAMETROS)).toBe(156.6);
    expect(litrosDeTraslado(78.3, PARAMETROS)).toBe(7.1);
  });
});

describe("validarParametros", () => {
  it("acepta los parámetros iniciales", () => {
    expect(validarParametros(PARAMETROS)).toBeNull();
  });

  it("rechaza valores en cero y un tope menor que el presupuesto", () => {
    expect(validarParametros({ ...PARAMETROS, costoPorKm: 0 })?.campo).toBe("costoPorKm");
    expect(
      validarParametros({ ...PARAMETROS, rendimientoKmPorLitro: 0 })?.motivo,
    ).toMatch(/rendimiento/);
    expect(validarParametros({ ...PARAMETROS, topeGasolinaMes: 1000 })).toEqual({
      campo: "topeGasolinaMes",
      motivo: "El tope de gasolina no puede ser menor que el presupuesto.",
    });
  });
});

describe("tiempo en el auto", () => {
  it("168 minutos son 35 % de la jornada y disparan la alerta; 100 no", () => {
    const km168 = (168 * 28) / 60;
    expect(tiempoEnAuto(km168)).toEqual({ minutos: 168, fraccion: 0.35 });
    expect(alertaTiempoEnAuto(km168)).toBe(true);
    expect(alertaTiempoEnAuto((100 * 28) / 60)).toBe(false);
  });
});

describe("resumenDeGasolina", () => {
  it("con $1,210 de $1,500 y tope $1,900 restan $690 y va dentro", () => {
    const r = resumenDeGasolina({
      gastado: 1210,
      parametros: PARAMETROS,
      kmQueFaltan: 40,
      topeExtra: 0,
    });
    expect(r.restante).toBe(690);
    expect(r.kmRestantes).toBe(345);
    expect(r.estado).toBe("DENTRO");
    expect(r.teAlcanza).toBe(true);
  });

  it("con $1,600 va sobre el presupuesto y con $1,900 alcanza el tope", () => {
    expect(
      resumenDeGasolina({
        gastado: 1600,
        parametros: PARAMETROS,
        kmQueFaltan: 0,
        topeExtra: 0,
      }).estado,
    ).toBe("SOBRE_PRESUPUESTO");
    const tope = resumenDeGasolina({
      gastado: 1900,
      parametros: PARAMETROS,
      kmQueFaltan: 10,
      topeExtra: 0,
    });
    expect(tope.estado).toBe("TOPE_ALCANZADO");
    expect(tope.restante).toBe(0);
    expect(tope.teAlcanza).toBe(false);
  });

  it("un tope extra de $300 sube el tope efectivo a $2,200", () => {
    const r = resumenDeGasolina({
      gastado: 1900,
      parametros: PARAMETROS,
      kmQueFaltan: 0,
      topeExtra: 300,
    });
    expect(r.topeEfectivo).toBe(2200);
    expect(r.estado).toBe("SOBRE_PRESUPUESTO");
  });
});

describe("ventaPorPesoDeGasolina", () => {
  it("es nula sin venta o sin costo", () => {
    expect(ventaPorPesoDeGasolina(0, 156.6)).toBeNull();
    expect(ventaPorPesoDeGasolina(4000, 0)).toBeNull();
    expect(ventaPorPesoDeGasolina(4000, 156.6)).toBeCloseTo(25.54, 2);
  });
});
