import { describe, expect, it } from "vitest";

import { semillaProductos } from "@/modulos/catalogos";
import { enTransitoPorProducto, semillaOrdenesCompra } from "@/modulos/compras";
import { semillaDeTexto } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import { coberturaPorSucursal, combinarCobertura } from "../dominio/cobertura";
import { existencias, kardex } from "../dominio/existencias";
import { familiaDeProducto } from "../dominio/familias";
import type { MovimientoInventario } from "../dominio/tipos";
import { semillaMovimientos } from "./semillas";

/** Las fechas de siembra de la oleada: la semilla depende de hoy y de las cuentas por pagar. */
const FECHAS = ["2026-12-02", "2026-12-15", "2026-12-17", "2026-12-30", "2027-01-03"];

/**
 * Huella de las 45 salidas a proyecto, 6 ajustes y 4 traspasos (8 movimientos)
 * originales, tomada de la semilla antes del bloque de consumo reciente: si
 * el bloque cambiara un id, un producto o una cantidad, la huella cambiaría.
 */
const OPERACIONES_ORIGINALES = 59;
const HUELLA_OPERACIONES_ORIGINALES = 925_297_904;

function huellaDeOperaciones(movimientos: readonly MovimientoInventario[]): number {
  return semillaDeTexto(
    movimientos
      .filter((m) => m.origen !== "ORDEN_COMPRA")
      .slice(0, OPERACIONES_ORIGINALES)
      .map(
        (m) =>
          `${m.id}|${m.tipo}|${m.origen}|${m.productoId}|${m.almacenId}|${m.cantidad}`,
      )
      .join("\n"),
  );
}

describe.each(FECHAS)("consumo sembrado para la cobertura, con hoy = %s", (hoy) => {
  const movimientos = semillaMovimientos(hoy);
  const productos = semillaProductos(hoy);
  const descripcion = new Map(productos.map((p) => [p.id, p.descripcion]));
  const filas = coberturaPorSucursal(
    movimientos,
    productos,
    hoy,
    enTransitoPorProducto(semillaOrdenesCompra(hoy)),
  );

  it("cada sucursal tiene celdas por reponer, por vigilar y sanas, y un producto agotado con consumo", () => {
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const propias = filas.filter((f) => f.sucursalId === sucursalId);
      const porFamilia = Map.groupBy(propias, (f) =>
        familiaDeProducto(descripcion.get(f.productoId) ?? ""),
      );
      const niveles = new Set(
        [...porFamilia.values()].map((celda) => combinarCobertura(celda).nivel),
      );
      expect([...niveles], sucursalId).toEqual(
        expect.arrayContaining(["REPONER", "VIGILAR", "SANA"]),
      );
      expect(propias.some((f) => f.existencia === 0 && f.consumoDiario > 0)).toBe(true);
    }
  });

  it("ningún kárdex queda en negativo y la colección no pasa de 300 filas", () => {
    expect(movimientos.length).toBeLessThanOrEqual(300);
    for (const existencia of existencias(movimientos)) {
      for (const renglon of kardex(
        movimientos,
        existencia.productoId,
        existencia.almacenId,
      )) {
        expect(renglon.saldo).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("las salidas, ajustes y traspasos originales salen idénticos", () => {
    expect(huellaDeOperaciones(movimientos)).toBe(HUELLA_OPERACIONES_ORIGINALES);
  });

  it("el consumo reciente son salidas a proyecto de los últimos 60 días, de 6 a 10 productos por sucursal", () => {
    const recientes = movimientos
      .filter((m) => m.origen !== "ORDEN_COMPRA")
      .slice(OPERACIONES_ORIGINALES);
    expect(recientes.length).toBeGreaterThan(0);
    for (const m of recientes) {
      expect(m.tipo).toBe("SALIDA");
      expect(m.origen).toBe("MANUAL");
      expect(m.proyectoId).toBeDefined();
      expect(m.fecha < hoy).toBe(true);
    }
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const productosConConsumo = new Set(
        recientes.filter((m) => m.sucursalId === sucursalId).map((m) => m.productoId),
      );
      expect(productosConConsumo.size).toBeGreaterThanOrEqual(6);
      expect(productosConConsumo.size).toBeLessThanOrEqual(10);
    }
  });
});
