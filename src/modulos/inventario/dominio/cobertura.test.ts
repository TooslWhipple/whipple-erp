import { describe, expect, it } from "vitest";

import {
  OBJETIVO_COBERTURA_DIAS,
  VENTANA_CONSUMO_DIAS,
  cantidadSugerida,
  claveDeTransito,
  coberturaEnDias,
  coberturaPorSucursal,
  combinarCobertura,
  consumoDiario,
  esConsumo,
  nivelDeCobertura,
} from "./cobertura";
import { unMovimiento } from "./fixtures";

const HOY = "2026-12-15";

describe("reglas de cobertura", () => {
  it("con 300 en existencia, 50 en tránsito y 10 por día cubre 35 días: sana", () => {
    const dias = coberturaEnDias(300, 10, 50);
    expect(dias).toBe(35);
    expect(nivelDeCobertura(dias)).toBe("SANA");
    expect(cantidadSugerida(300, 10, 50)).toBe(0);
  });

  it("con 40 por día son 8.75 días: reponer, y se sugieren 850", () => {
    const dias = coberturaEnDias(300, 40, 50);
    expect(dias).toBe(8.75);
    expect(nivelDeCobertura(dias)).toBe("REPONER");
    expect(cantidadSugerida(300, 40, 50)).toBe(850);
    expect(OBJETIVO_COBERTURA_DIAS).toBe(30);
  });

  it("entre 10 y 26 días es vigilar, y sin consumo no hay días", () => {
    expect(nivelDeCobertura(10)).toBe("VIGILAR");
    expect(nivelDeCobertura(25.9)).toBe("VIGILAR");
    expect(nivelDeCobertura(26)).toBe("SANA");
    expect(coberturaEnDias(100, 0)).toBeNull();
    expect(nivelDeCobertura(null)).toBe("SIN_CONSUMO");
  });

  it("lo sugerido se redondea hacia arriba sin ruido de flotantes", () => {
    expect(cantidadSugerida(0, 0.2)).toBe(6);
    expect(cantidadSugerida(0, 0.21)).toBe(7);
  });
});

describe("consumo diario", () => {
  it("solo cuentan las salidas manuales dentro de la ventana", () => {
    const movimientos = [
      unMovimiento({ id: "1", cantidad: 150, fecha: "2026-12-01" }),
      unMovimiento({ id: "2", cantidad: 75, fecha: "2026-07-01" }),
      unMovimiento({ id: "3", cantidad: 30, origen: "TRASPASO" }),
      unMovimiento({ id: "4", cantidad: 30, origen: "AJUSTE" }),
      unMovimiento({ id: "5", cantidad: 30, tipo: "ENTRADA" }),
    ];
    expect(consumoDiario(movimientos, "prod-1", HOY)).toBe(150 / VENTANA_CONSUMO_DIAS);
    expect(consumoDiario(movimientos, "prod-1", HOY, 300)).toBe(225 / 300);
  });

  it("las salidas por venta también son consumo; traspasos y ajustes siguen sin serlo", () => {
    const venta = unMovimiento({
      id: "v",
      cantidad: 30,
      origen: "VENTA",
      origenId: "fac-1",
    });
    expect(esConsumo(unMovimiento())).toBe(true);
    expect(esConsumo(venta)).toBe(true);
    expect(esConsumo(unMovimiento({ origen: "TRASPASO" }))).toBe(false);
    expect(esConsumo(unMovimiento({ origen: "AJUSTE" }))).toBe(false);
    expect(esConsumo(unMovimiento({ origen: "VENTA", tipo: "ENTRADA" }))).toBe(false);
    const movimientos = [
      unMovimiento({ id: "1", cantidad: 150, fecha: "2026-12-01" }),
      venta,
      unMovimiento({ id: "3", cantidad: 30, origen: "TRASPASO" }),
      unMovimiento({ id: "4", cantidad: 30, origen: "AJUSTE" }),
    ];
    expect(consumoDiario(movimientos, "prod-1", HOY)).toBe(180 / VENTANA_CONSUMO_DIAS);
  });
});

describe("cobertura por sucursal", () => {
  const entrada = (
    id: string,
    productoId: string,
    cantidad: number,
    sucursalId = "suc-001",
  ) =>
    unMovimiento({
      id,
      tipo: "ENTRADA",
      origen: "ORDEN_COMPRA",
      productoId,
      cantidad,
      fecha: "2026-06-01",
      sucursalId,
      almacenId: sucursalId === "suc-001" ? "alm-1" : "alm-2",
    });

  it("sin salidas manuales el nivel es sin consumo; un traspaso y un ajuste no son consumo", () => {
    const filas = coberturaPorSucursal(
      [
        entrada("e1", "prod-1", 100),
        unMovimiento({
          id: "t",
          origen: "TRASPASO",
          cantidad: 20,
          almacenContraparteId: "alm-9",
        }),
        unMovimiento({ id: "a", origen: "AJUSTE", cantidad: 5, motivo: "Merma" }),
      ],
      [{ id: "prod-1", inventariable: true }],
      HOY,
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      existencia: 75,
      consumoDiario: 0,
      nivel: "SIN_CONSUMO",
    });
  });

  it("suma los almacenes de la sucursal, aplica el tránsito y deja fuera lo no inventariable", () => {
    const movimientos = [
      entrada("e1", "prod-1", 150),
      { ...entrada("e2", "prod-1", 10), almacenId: "alm-3" },
      unMovimiento({ id: "s1", cantidad: 150 }),
      entrada("e3", "prod-2", 10),
      entrada("e4", "prod-1", 40, "suc-002"),
    ];
    const filas = coberturaPorSucursal(
      movimientos,
      [
        { id: "prod-1", inventariable: true },
        { id: "prod-2", inventariable: false },
      ],
      HOY,
      new Map([[claveDeTransito("suc-001", "prod-1"), 10]]),
    );
    expect(filas.map((f) => `${f.sucursalId}|${f.productoId}`)).toEqual([
      "suc-001|prod-1",
      "suc-002|prod-1",
    ]);
    expect(filas[0]).toMatchObject({
      existencia: 10,
      enTransito: 10,
      consumoDiario: 1,
      dias: 20,
    });
    expect(filas[0].nivel).toBe("VIGILAR");
    expect(filas[1]).toMatchObject({ existencia: 40, nivel: "SIN_CONSUMO" });
  });

  it("combinar suma existencia, tránsito y consumo y saca los días del conjunto", () => {
    const base = { sucursalId: "suc-001", dias: null, nivel: "SANA" as const };
    const combinada = combinarCobertura([
      {
        ...base,
        productoId: "a",
        existencia: 100,
        enTransito: 0,
        consumoDiario: 5,
        sugerida: 0,
      },
      {
        ...base,
        productoId: "b",
        existencia: 20,
        enTransito: 0,
        consumoDiario: 5,
        sugerida: 130,
      },
    ]);
    expect(combinada).toMatchObject({
      existencia: 120,
      consumoDiario: 10,
      dias: 12,
      nivel: "VIGILAR",
      sugerida: 130,
    });
  });
});
