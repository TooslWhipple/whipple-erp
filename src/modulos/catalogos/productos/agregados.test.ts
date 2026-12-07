import { describe, expect, it } from "vitest";

import type { Producto } from "../dominio/tipos";
import {
  conteoPorTipo,
  filtrarProductos,
  kpisProductos,
  margenDeProducto,
} from "./agregados";

function producto(cambios: Partial<Producto> & Pick<Producto, "id">): Producto {
  return {
    clave: cambios.id,
    descripcion: "Producto",
    tipo: "PRODUCTO",
    unidad: "PZA",
    precioVenta: 100,
    costo: 75,
    moneda: "MXN",
    tasaIva: 0.16,
    inventariable: true,
    activo: true,
    creadoEn: "2025-06-10T09:00:00",
    actualizadoEn: "2025-06-10T09:00:00",
    ...cambios,
  };
}

const PRODUCTOS = [
  producto({ id: "prod-0001" }),
  producto({ id: "prod-0002", tipo: "SERVICIO", inventariable: false, costo: 50 }),
  producto({ id: "prod-0003", activo: false, costo: 10 }),
  producto({ id: "prod-0004", tipo: "SERVICIO", inventariable: false, precioVenta: 0 }),
];

describe("margenDeProducto", () => {
  it("es el precio menos el costo sobre el precio", () => {
    expect(margenDeProducto({ precioVenta: 100, costo: 75 })).toBeCloseTo(0.25);
  });

  it("no hay margen con precio cero", () => {
    expect(margenDeProducto({ precioVenta: 0, costo: 30 })).toBeNull();
  });
});

describe("filtrarProductos", () => {
  it("filtra por tipo y estado", () => {
    expect(
      filtrarProductos(PRODUCTOS, { tipo: "SERVICIO", estado: "todos" }).map((p) => p.id),
    ).toEqual(["prod-0002", "prod-0004"]);
    expect(
      filtrarProductos(PRODUCTOS, { tipo: "PRODUCTO", estado: "activos" }).map(
        (p) => p.id,
      ),
    ).toEqual(["prod-0001"]);
  });
});

describe("conteoPorTipo", () => {
  it("separa productos y servicios", () => {
    expect(conteoPorTipo(PRODUCTOS)).toEqual({ todos: 4, PRODUCTO: 2, SERVICIO: 2 });
  });
});

describe("kpisProductos", () => {
  it("promedia el margen de los activos con precio", () => {
    const kpis = kpisProductos(PRODUCTOS);
    expect(kpis.activos).toBe(3);
    expect(kpis.servicios).toBe(2);
    expect(kpis.margenPromedio).toBeCloseTo((0.25 + 0.5) / 2);
  });

  it("sin productos con precio no hay margen promedio", () => {
    expect(kpisProductos([]).margenPromedio).toBeNull();
  });
});
