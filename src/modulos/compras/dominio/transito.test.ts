import { describe, expect, it } from "vitest";

import { claveDeTransito } from "@/modulos/inventario";

import { enTransitoPorProducto } from "./transito";
import type { OrdenCompra, PartidaOrden } from "./tipos";

function partida(id: string, cambios: Partial<PartidaOrden> = {}): PartidaOrden {
  return {
    id,
    productoId: "prod-1",
    descripcion: "Varilla",
    unidad: "PZA",
    cantidad: 100,
    costoUnitario: 10,
    cantidadRecibida: 40,
    ...cambios,
  };
}

function orden(cambios: Partial<OrdenCompra> = {}): OrdenCompra {
  return {
    id: "oc-1",
    folio: "OC-2026-0001",
    proveedorId: "prov-1",
    almacenId: "alm-1",
    fecha: "2026-12-01",
    partidas: [partida("p1")],
    iva: 0,
    cancelada: false,
    emitidaPor: "usr-1",
    sucursalId: "suc-001",
    creadoEn: "2026-12-01T10:00:00",
    actualizadoEn: "2026-12-01T10:00:00",
    ...cambios,
  };
}

describe("tránsito por producto", () => {
  it("una orden con 100 pedidas y 40 recibidas suma 60 en su sucursal", () => {
    const transito = enTransitoPorProducto([orden()]);
    expect(transito.get(claveDeTransito("suc-001", "prod-1"))).toBe(60);
    expect(transito.get(claveDeTransito("suc-002", "prod-1"))).toBeUndefined();
  });

  it("una cancelada no suma y una partida sin producto se ignora", () => {
    const transito = enTransitoPorProducto([
      orden(),
      orden({ id: "oc-2", cancelada: true }),
      orden({
        id: "oc-3",
        partidas: [
          partida("p1", { productoId: undefined, descripcion: "Flete" }),
          partida("p2", { cantidad: 15, cantidadRecibida: 0 }),
        ],
      }),
      orden({ id: "oc-4", sucursalId: "suc-002", partidas: [partida("p1")] }),
    ]);
    expect([...transito.entries()].sort()).toEqual([
      ["suc-001|prod-1", 75],
      ["suc-002|prod-1", 60],
    ]);
  });
});
