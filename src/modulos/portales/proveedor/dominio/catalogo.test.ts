import { describe, expect, it } from "vitest";

import { catalogoDeProveedor } from "./catalogo";
import { OTRO_PROVEEDOR, PROVEEDOR, unaOrden, unProducto } from "./fixtures";

const partida = unaOrden().partidas[0];

describe("catálogo de artículos del proveedor", () => {
  it("por producto toma el costo de la orden más reciente y suma piezas pedidas y recibidas", () => {
    const ordenes = [
      unaOrden({
        id: "ord-1",
        fecha: "2026-11-01",
        partidas: [{ ...partida, cantidad: 10, cantidadRecibida: 10, costoUnitario: 95 }],
      }),
      unaOrden({
        id: "ord-2",
        fecha: "2026-12-01",
        partidas: [{ ...partida, cantidad: 5, cantidadRecibida: 2, costoUnitario: 105 }],
      }),
    ];
    expect(catalogoDeProveedor(ordenes, [unProducto()], PROVEEDOR)).toEqual([
      {
        productoId: "prod-1",
        clave: "VAR-38",
        descripcion: "Varilla corrugada 3/8",
        unidad: "PZA",
        ultimoCosto: 105,
        piezasPedidas: 15,
        piezasRecibidas: 12,
        ultimaOrden: "2026-12-01",
      },
    ]);
  });

  it("deja fuera las órdenes canceladas, las partidas sin producto y las órdenes de otro proveedor", () => {
    const ordenes = [
      unaOrden({ id: "ord-1", cancelada: true }),
      unaOrden({
        id: "ord-2",
        partidas: [{ ...partida, id: "p2", productoId: undefined, descripcion: "Flete" }],
      }),
      unaOrden({ id: "ord-3", proveedorId: OTRO_PROVEEDOR }),
    ];
    expect(catalogoDeProveedor(ordenes, [unProducto()], PROVEEDOR)).toEqual([]);
  });

  it("un producto que ya no está en el catálogo sale sin clave, con la descripción de la partida", () => {
    const [fila] = catalogoDeProveedor([unaOrden()], [], PROVEEDOR);
    expect(fila).not.toHaveProperty("clave");
    expect(fila.descripcion).toBe("Varilla corrugada");
  });

  it("no lleva el costo de lista de la empresa", () => {
    const [fila] = catalogoDeProveedor([unaOrden()], [unProducto()], PROVEEDOR);
    expect(fila).not.toHaveProperty("costo");
    expect(fila.ultimoCosto).toBe(100);
  });
});
