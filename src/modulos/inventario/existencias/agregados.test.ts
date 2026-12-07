import { describe, expect, it } from "vitest";

import type { Producto } from "@/modulos/catalogos";

import type { Almacen, MovimientoInventario } from "../dominio/tipos";
import { filasExistencias, kpisExistencias, valorPorAlmacen } from "./agregados";

const MOMENTO = "2026-11-01T10:00:00";

function producto(id: string, clave: string, cambios: Partial<Producto> = {}): Producto {
  return {
    id,
    clave,
    descripcion: `Producto ${clave}`,
    tipo: "PRODUCTO",
    unidad: "PZA",
    precioVenta: 10,
    costo: 5,
    moneda: "MXN",
    tasaIva: 0.16,
    inventariable: true,
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function almacen(id: string, clave: string, activo = true): Almacen {
  return {
    id,
    clave,
    nombre: clave,
    ubicacion: "",
    activo,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

function movimiento(
  id: string,
  productoId: string,
  almacenId: string,
  tipo: "ENTRADA" | "SALIDA",
  cantidad: number,
  costoUnitario: number,
): MovimientoInventario {
  return {
    id,
    tipo,
    origen: "MANUAL",
    productoId,
    almacenId,
    fecha: "2026-11-01",
    cantidad,
    costoUnitario,
    referencia: id,
    registradoPor: "usr-006",
    sucursalId: "suc-001",
    creadoEn: `2026-11-01T10:0${id.slice(-1)}:00`,
    actualizadoEn: MOMENTO,
  };
}

const PRODUCTOS = [
  producto("p1", "MAT-002"),
  producto("p2", "MAT-001"),
  producto("p3", "MAT-003"),
  producto("p4", "SRV-001", { tipo: "SERVICIO", inventariable: false }),
];
const ALMACENES = [
  almacen("a1", "ALM-01"),
  almacen("a2", "ALM-02"),
  almacen("a3", "ALM-03", false),
];
const MOVIMIENTOS = [
  movimiento("m1", "p1", "a1", "ENTRADA", 10, 100),
  movimiento("m2", "p2", "a1", "ENTRADA", 4, 50),
  movimiento("m3", "p2", "a2", "ENTRADA", 2, 50),
  movimiento("m4", "p2", "a2", "SALIDA", 2, 50),
];

describe("existencias de la pantalla", () => {
  it("ordena por clave de producto y almacén, e incluye las que quedaron en cero", () => {
    const filas = filasExistencias(MOVIMIENTOS, PRODUCTOS, ALMACENES);
    expect(filas.map((f) => f.id)).toEqual(["p2|a1", "p2|a2", "p1|a1"]);
    expect(filas[1].existencia.cantidad).toBe(0);
    expect(filasExistencias(MOVIMIENTOS, PRODUCTOS, ALMACENES, "a2")).toHaveLength(1);
  });

  it("calcula valor total, productos con y sin existencia y almacenes activos", () => {
    expect(kpisExistencias(MOVIMIENTOS, PRODUCTOS, ALMACENES)).toEqual({
      valorTotal: 1200,
      productosConExistencia: 2,
      productosSinExistencia: 1,
      almacenes: 2,
    });
    expect(kpisExistencias(MOVIMIENTOS, PRODUCTOS, ALMACENES, "a2")).toEqual({
      valorTotal: 0,
      productosConExistencia: 0,
      productosSinExistencia: 3,
      almacenes: 1,
    });
  });

  it("suma el valor del inventario por almacén", () => {
    const valores = valorPorAlmacen(MOVIMIENTOS);
    expect(valores.get("a1")).toBe(1200);
    expect(valores.get("a2")).toBe(0);
    expect(valores.get("a3")).toBeUndefined();
  });
});
