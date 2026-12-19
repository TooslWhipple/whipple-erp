import { describe, expect, it } from "vitest";

import {
  desviacionDeEmbarque,
  lineaEnPesos,
  resumenDeCostos,
  totalesDeCostos,
  validarLinea,
} from "./costos";
import { unEmbarque, unaLinea } from "./fixtures";

describe("costos contra presupuesto", () => {
  it("1,000 dólares a 18.5 son 18,500 pesos; el real sin capturar queda sin valor", () => {
    expect(
      lineaEnPesos({ moneda: "USD", tipoCambio: 18.5, presupuesto: 1_000, real: 1_000 }),
    ).toEqual({ presupuestoMxn: 18_500, realMxn: 18_500 });
    expect(
      lineaEnPesos({ moneda: "MXN", tipoCambio: 1, presupuesto: 500 }).realMxn,
    ).toBeUndefined();
  });

  it("12,000 reales contra 10,000 presupuestados es +2,000 y 20%, en rojo", () => {
    const desviacion = desviacionDeEmbarque([
      unaLinea({ presupuesto: 10_000, real: 12_000 }),
    ]);
    expect(desviacion.diferenciaMxn).toBe(2_000);
    expect(desviacion.fraccion).toBeCloseTo(0.2);
    expect(desviacion.semaforo).toBe("ROJO");
  });

  it("un embarque sin ningún real no tiene desviación ni semáforo", () => {
    const desviacion = desviacionDeEmbarque([
      unaLinea(),
      unaLinea({ concepto: "SEGURO" }),
    ]);
    expect(desviacion.fraccion).toBeUndefined();
    expect(desviacion.semaforo).toBeUndefined();
  });

  it("un concepto sin real no cuenta contra el presupuesto", () => {
    const desviacion = desviacionDeEmbarque([
      unaLinea({ presupuesto: 10_000, real: 9_000 }),
      unaLinea({ concepto: "MANIOBRAS", presupuesto: 50_000 }),
    ]);
    expect(desviacion.presupuestoMxn).toBe(10_000);
    expect(desviacion.diferenciaMxn).toBe(-1_000);
    expect(desviacion.semaforo).toBe("VERDE");
  });

  it("con presupuesto 0 y real de 500 la fracción no tiene valor y es rojo; con real 0, verde", () => {
    const sobre = desviacionDeEmbarque([unaLinea({ presupuesto: 0, real: 500 })]);
    expect(sobre.fraccion).toBeUndefined();
    expect(sobre.semaforo).toBe("ROJO");
    expect(desviacionDeEmbarque([unaLinea({ presupuesto: 0, real: 0 })]).semaforo).toBe(
      "VERDE",
    );
  });

  it("el 10% exacto es ámbar y por debajo del presupuesto es verde", () => {
    expect(
      desviacionDeEmbarque([unaLinea({ presupuesto: 10_000, real: 11_000 })]).semaforo,
    ).toBe("AMBAR");
    expect(
      desviacionDeEmbarque([unaLinea({ presupuesto: 10_000, real: 11_000.01 })]).semaforo,
    ).toBe("ROJO");
    expect(
      desviacionDeEmbarque([unaLinea({ presupuesto: 10_000, real: 9_999 })]).semaforo,
    ).toBe("VERDE");
  });

  it("valida montos, tipo de cambio y el 1 de las líneas en pesos", () => {
    expect(
      validarLinea({ moneda: "USD", tipoCambio: 18.5, presupuesto: 100 }),
    ).toBeNull();
    expect(
      validarLinea({ moneda: "MXN", tipoCambio: 18.5, presupuesto: 100 })?.campo,
    ).toBe("tipoCambio");
    expect(validarLinea({ moneda: "USD", tipoCambio: 0, presupuesto: 100 })?.campo).toBe(
      "tipoCambio",
    );
    expect(validarLinea({ moneda: "MXN", tipoCambio: 1, presupuesto: -1 })?.campo).toBe(
      "presupuesto",
    );
    expect(
      validarLinea({ moneda: "MXN", tipoCambio: 1, presupuesto: 1, real: -5 })?.campo,
    ).toBe("real");
  });
});

describe("resumen y totales", () => {
  const enRojo = unEmbarque({ id: "a" });
  const enAmbar = unEmbarque({ id: "b" });
  const sinReal = unEmbarque({ id: "c" });
  const lineas = [
    unaLinea({ id: "1", embarqueId: "a", presupuesto: 10_000, real: 13_000 }),
    unaLinea({
      id: "2",
      embarqueId: "a",
      concepto: "FLETE_MARITIMO",
      moneda: "USD",
      tipoCambio: 18,
      presupuesto: 1_000,
    }),
    unaLinea({ id: "3", embarqueId: "b", presupuesto: 10_000, real: 10_500 }),
    unaLinea({ id: "4", embarqueId: "c", presupuesto: 7_000 }),
  ];

  it("resume por embarque el presupuesto total, el real parcial y los conceptos sin real", () => {
    const [a, b, c] = resumenDeCostos([enRojo, enAmbar, sinReal], lineas);
    expect(a.presupuestoTotalMxn).toBe(28_000);
    expect(a.realParcialMxn).toBe(13_000);
    expect(a.conceptosSinReal).toBe(1);
    expect(a.desviacion.semaforo).toBe("ROJO");
    expect(b.desviacion.semaforo).toBe("AMBAR");
    expect(c.desviacion.semaforo).toBeUndefined();
    expect(c.conceptosSinReal).toBe(1);
  });

  it("los totales cuentan en rojo solo a los que pasan la tolerancia y no restan presupuesto sin real", () => {
    const totales = totalesDeCostos([enRojo, enAmbar, sinReal], lineas);
    expect(totales.presupuestoMxn).toBe(45_000);
    expect(totales.realMxn).toBe(23_500);
    expect(totales.diferenciaMxn).toBe(3_500);
    expect(totales.fraccion).toBeCloseTo(0.175);
    expect(totales.embarquesEnRojo).toBe(1);
  });

  it("los totales solo toman las líneas de los embarques dados", () => {
    expect(totalesDeCostos([sinReal], lineas).presupuestoMxn).toBe(7_000);
  });
});
