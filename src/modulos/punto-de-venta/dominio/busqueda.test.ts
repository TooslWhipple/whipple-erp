import { describe, expect, it } from "vitest";

import { articuloPorClave, buscarArticulos, existenciaEnOtrasTiendas } from "./busqueda";
import { unProducto } from "./fixtures";

const PRODUCTOS = [
  unProducto({ id: "cem", clave: "CEM-001", descripcion: "Cemento gris CPC 30R" }),
  unProducto({ id: "mor", clave: "MOR-001", descripcion: "Mortero para albañilería" }),
  unProducto({
    id: "srv",
    clave: "SRV-001",
    descripcion: "Cemento colado",
    inventariable: false,
  }),
  unProducto({
    id: "ina",
    clave: "CEM-002",
    descripcion: "Cemento blanco",
    activo: false,
  }),
];
const EXISTENCIAS = new Map([["cem", 12]]);

describe("búsqueda de artículos", () => {
  it("«cemento» encuentra sin acentos ni mayúsculas, solo inventariables activos", () => {
    const encontrados = buscarArticulos(PRODUCTOS, EXISTENCIAS, "CÉMENTO");
    expect(encontrados.map((a) => a.producto.id)).toEqual(["cem"]);
    expect(encontrados[0]).toMatchObject({ existencia: 12, enStock: true });
    expect(buscarArticulos(PRODUCTOS, EXISTENCIAS, "albanileria")[0].producto.id).toBe(
      "mor",
    );
  });

  it("un producto sin existencia sale «Sin stock»", () => {
    const [mortero] = buscarArticulos(PRODUCTOS, EXISTENCIAS, "MOR-001");
    expect(mortero).toMatchObject({ existencia: 0, enStock: false });
  });

  it("el escaneo busca la clave exacta, sin importar mayúsculas", () => {
    expect(articuloPorClave(PRODUCTOS, " cem-001 ")?.id).toBe("cem");
    expect(articuloPorClave(PRODUCTOS, "CEM-00")).toBeUndefined();
    expect(articuloPorClave(PRODUCTOS, "SRV-001")).toBeUndefined();
    expect(articuloPorClave(PRODUCTOS, "")).toBeUndefined();
  });

  it("las otras tiendas salen de mayor a menor existencia, sin la propia ni las vacías", () => {
    expect(
      existenciaEnOtrasTiendas(
        "mor",
        [
          { sucursalId: "suc-001", productoId: "mor", cantidad: 0 },
          { sucursalId: "suc-002", productoId: "mor", cantidad: 5 },
          { sucursalId: "suc-003", productoId: "mor", cantidad: 40 },
          { sucursalId: "suc-004", productoId: "mor", cantidad: 0 },
          { sucursalId: "suc-002", productoId: "cem", cantidad: 9 },
        ],
        "suc-001",
      ).map((e) => e.sucursalId),
    ).toEqual(["suc-003", "suc-002"]);
  });
});
