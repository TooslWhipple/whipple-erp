import { describe, expect, it } from "vitest";

import { semillaProductos } from "@/modulos/catalogos";
import { semillaCuentasPorPagar } from "@/modulos/finanzas";
import { semillaProyectos } from "@/modulos/proyectos";
import { sumar } from "@/nucleo/dinero";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import { existencias, kardex } from "../dominio/existencias";
import {
  IDS_ORDENES_PARCIALES_SEMBRADAS,
  semillaAlmacenes,
  semillaMovimientos,
} from "./semillas";

const HOY = "2026-12-07";

const almacenes = semillaAlmacenes(HOY);
const movimientos = semillaMovimientos(HOY);
const productos = semillaProductos(HOY);
const proyectos = semillaProyectos(HOY);
const cuentasDeOrden = semillaCuentasPorPagar(HOY).filter(
  (cuenta) => cuenta.origen === "ORDEN_COMPRA",
);

describe("semilla de almacenes", () => {
  it("trae 2 generales y 2 de obra, uno por sucursal, de proyectos en curso de su sucursal", () => {
    expect(almacenes).toHaveLength(4);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const propios = almacenes.filter((a) => a.sucursalId === sucursalId);
      expect(propios.filter((a) => a.activo).length).toBeGreaterThanOrEqual(2);
      expect(propios.filter((a) => !a.proyectoId)).toHaveLength(1);
      const deObra = propios.filter((a) => a.proyectoId);
      expect(deObra).toHaveLength(1);
      const proyecto = proyectos.find((p) => p.id === deObra[0].proyectoId);
      expect(proyecto?.estado).toBe("EN_CURSO");
      expect(proyecto?.sucursalId).toBe(sucursalId);
    }
    expect(new Set(almacenes.map((a) => a.clave)).size).toBe(4);
  });
});

describe("semilla de movimientos", () => {
  it("es determinista y no pasa de 300 movimientos", () => {
    expect(semillaMovimientos(HOY)).toEqual(movimientos);
    expect(movimientos.length).toBeLessThanOrEqual(300);
    expect(new Set(movimientos.map((m) => m.id)).size).toBe(movimientos.length);
  });

  it("solo mueve productos inventariables, con cantidades positivas y fechas no futuras", () => {
    const inventariables = new Set(
      productos.filter((p) => p.inventariable).map((p) => p.id),
    );
    for (const movimiento of movimientos) {
      expect(inventariables.has(movimiento.productoId)).toBe(true);
      expect(movimiento.cantidad).toBeGreaterThan(0);
      expect(movimiento.costoUnitario).toBeGreaterThan(0);
      expect(movimiento.fecha <= HOY).toBe(true);
      const almacen = almacenes.find((a) => a.id === movimiento.almacenId);
      expect(movimiento.sucursalId).toBe(almacen?.sucursalId);
    }
  });

  it("ningún kárdex sembrado queda en negativo en ningún punto", () => {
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

  it("las entradas de cada cuenta de orden de compra suman su subtotal al centavo", () => {
    expect(cuentasDeOrden.length).toBeGreaterThanOrEqual(30);
    for (const cuenta of cuentasDeOrden) {
      const entradas = movimientos.filter(
        (m) => m.origen === "ORDEN_COMPRA" && m.origenId === cuenta.origenId,
      );
      expect(entradas.length).toBeGreaterThanOrEqual(1);
      expect(entradas.length).toBeLessThanOrEqual(4);
      expect(sumar(entradas.map((m) => m.cantidad * m.costoUnitario))).toBe(
        cuenta.subtotal,
      );
      const general = almacenes.find(
        (a) => a.sucursalId === cuenta.sucursalId && !a.proyectoId,
      );
      for (const entrada of entradas) {
        expect(entrada.tipo).toBe("ENTRADA");
        expect(entrada.sucursalId).toBe(cuenta.sucursalId);
        expect(entrada.almacenId).toBe(general?.id);
        expect(entrada.fecha).toBe(cuenta.fechaEmision);
        expect(entrada.proyectoId).toBe(cuenta.proyectoId);
        expect(entrada.referencia).toMatch(/^OC-\d{4}-\d{4}$/);
      }
      expect(new Set(entradas.map((m) => m.referencia)).size).toBe(1);
    }
  });

  it("siembra lo recibido de las órdenes parciales", () => {
    for (const ordenId of IDS_ORDENES_PARCIALES_SEMBRADAS) {
      const entradas = movimientos.filter((m) => m.origenId === ordenId);
      expect(entradas.length).toBeGreaterThanOrEqual(2);
      expect(new Set(entradas.map((m) => m.almacenId)).size).toBe(1);
    }
    const folios = movimientos
      .filter((m) => m.origen === "ORDEN_COMPRA")
      .map((m) => `${m.origenId}|${m.referencia}`);
    const porOrden = new Map(folios.map((par) => par.split("|") as [string, string]));
    expect(new Set(porOrden.values()).size).toBe(porOrden.size);
  });

  it("trae 6 ajustes con motivo y 4 traspasos en pares de la misma sucursal", () => {
    const ajustes = movimientos.filter((m) => m.origen === "AJUSTE");
    expect(ajustes).toHaveLength(6);
    expect(ajustes.every((m) => (m.motivo ?? "").length > 0)).toBe(true);
    expect(ajustes.filter((m) => m.tipo === "ENTRADA")).toHaveLength(3);

    const traspasos = movimientos.filter((m) => m.origen === "TRASPASO");
    expect(traspasos).toHaveLength(8);
    const porReferencia = new Map<string, typeof traspasos>();
    for (const movimiento of traspasos) {
      porReferencia.set(movimiento.referencia, [
        ...(porReferencia.get(movimiento.referencia) ?? []),
        movimiento,
      ]);
    }
    expect(porReferencia.size).toBe(4);
    for (const par of porReferencia.values()) {
      const [salida, entrada] = par;
      expect(salida.tipo).toBe("SALIDA");
      expect(entrada.tipo).toBe("ENTRADA");
      expect(entrada.costoUnitario).toBe(salida.costoUnitario);
      expect(entrada.cantidad).toBe(salida.cantidad);
      expect(entrada.sucursalId).toBe(salida.sucursalId);
      expect(entrada.almacenContraparteId).toBe(salida.almacenId);
    }
  });

  it("deja unos 35 productos con existencia y existencias en el general de cada sucursal", () => {
    const vigentes = existencias(movimientos).filter((e) => e.cantidad > 0);
    const conExistencia = new Set(vigentes.map((e) => e.productoId));
    expect(conExistencia.size).toBeGreaterThanOrEqual(30);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const general = almacenes.find((a) => a.sucursalId === sucursalId && !a.proyectoId);
      expect(vigentes.some((e) => e.almacenId === general?.id)).toBe(true);
    }
    expect(
      movimientos.filter(
        (m) => m.origen === "MANUAL" && m.tipo === "SALIDA" && m.proyectoId,
      ).length,
    ).toBeGreaterThan(20);
  });
});
