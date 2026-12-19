import { describe, expect, it } from "vitest";

import { FAMILIAS } from "@/modulos/inventario";
import { anioDe } from "@/nucleo/fechas";

import { estadoVisibleDePromocion, mejorPromocion } from "../dominio/promociones";
import { movimientosDeCaducidad, saldosPorLote } from "../dominio/puntos";
import {
  ID_REGLA_PUNTOS_CONTADO,
  ID_REGLA_PUNTOS_CREDITO,
  semillaMovimientosDePuntos,
  semillaPromociones,
  semillaReglasDePuntos,
} from "./semillas-promociones-y-puntos";

const FECHAS = ["2026-12-07", "2026-12-16", "2027-02-10"];
const TOPE_FILAS = 300;

describe.each(FECHAS)("semillas de promociones y puntos sembradas el %s", (hoy) => {
  const promociones = semillaPromociones(hoy);
  const movimientos = semillaMovimientosDePuntos(hoy);

  it("hay ocho promociones, con una en cada estado", () => {
    expect(promociones.map((p) => p.id)).toEqual([
      "prom-0001",
      "prom-0002",
      "prom-0003",
      "prom-0004",
      "prom-0005",
      "prom-0006",
      "prom-0007",
      "prom-0008",
    ]);
    const estados = new Set(promociones.map((p) => estadoVisibleDePromocion(p, hoy)));
    expect(estados).toEqual(new Set(["PROGRAMADA", "VIGENTE", "POR_VENCER", "VENCIDA"]));
  });

  it("la de liquidación no tiene fin y la de crédito trae descuento 0", () => {
    const liquidacion = promociones.find((p) => p.origen === "LIQUIDACION");
    expect(liquidacion?.fin).toBeUndefined();
    expect(promociones.some((p) => p.tipo === "CREDITO" && p.descuento === 0)).toBe(true);
  });

  it("los departamentos salen de las familias de inventario", () => {
    for (const promocion of promociones) {
      expect(promocion.departamentos.every((d) => FAMILIAS.includes(d))).toBe(true);
    }
  });

  it("con dos promociones vigentes en un departamento gana la de mayor descuento", () => {
    const ganadora = mejorPromocion({ departamento: FAMILIAS[0] }, promociones, {
      fecha: hoy,
      sucursalId: "suc-001",
      tipoDeVenta: "CONTADO",
    });
    expect(ganadora?.id).toBe("prom-0003");
  });

  it("ningún saldo por lote es negativo y la caducidad ya está escrita", () => {
    const clientes = new Set(movimientos.map((m) => m.clienteId));
    for (const clienteId of clientes) {
      for (const lote of saldosPorLote(movimientos, clienteId)) {
        expect(lote.saldo, `${clienteId} ${lote.anioDeLote}`).toBeGreaterThanOrEqual(0);
      }
    }
    expect(movimientosDeCaducidad(movimientos, hoy)).toEqual([]);
  });

  it("trae lotes del año en curso y del anterior, canjes y caducidades", () => {
    const anio = anioDe(hoy);
    const tipos = new Set(movimientos.map((m) => m.tipo));
    expect(tipos).toEqual(new Set(["ACUMULAR", "CANJEAR", "CADUCAR"]));
    expect(movimientos.some((m) => m.anioDeLote === anio - 1)).toBe(true);
    expect(movimientos.every((m) => m.fecha <= hoy)).toBe(true);
    const clientes = new Set(movimientos.map((m) => m.clienteId)).size;
    expect(clientes).toBeGreaterThanOrEqual(12);
    expect(clientes).toBeLessThanOrEqual(15);
  });

  it("ninguna colección pasa del tope de filas", () => {
    expect(movimientos.length).toBeLessThanOrEqual(TOPE_FILAS);
    expect(movimientos.length).toBeGreaterThanOrEqual(40);
    expect(promociones.length).toBeLessThanOrEqual(TOPE_FILAS);
  });

  it("la semilla es idéntica con la misma fecha", () => {
    expect(semillaMovimientosDePuntos(hoy)).toEqual(movimientos);
    expect(semillaPromociones(hoy)).toEqual(promociones);
  });
});

describe("reglas de puntos", () => {
  it("contado da 1 punto por cada $50 y crédito por cada $100, y el punto vale $1", () => {
    expect(semillaReglasDePuntos("2026-12-16")).toEqual([
      expect.objectContaining({
        id: ID_REGLA_PUNTOS_CONTADO,
        tipoDeVenta: "CONTADO",
        pesosPorBloque: 50,
        puntosPorBloque: 1,
        valorDelPunto: 1,
      }),
      expect.objectContaining({
        id: ID_REGLA_PUNTOS_CREDITO,
        tipoDeVenta: "CREDITO",
        pesosPorBloque: 100,
        valorDelPunto: 1,
      }),
    ]);
  });
});
