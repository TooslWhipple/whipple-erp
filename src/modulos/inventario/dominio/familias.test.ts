import { describe, expect, it } from "vitest";

import { semillaProductos } from "@/modulos/catalogos";

import { FAMILIAS, FAMILIA_SIN_CLASIFICAR, familiaDeProducto } from "./familias";

describe("familia de un producto", () => {
  it("todo producto inventariable sembrado cae en una familia distinta de «Otros»", () => {
    for (const producto of semillaProductos("2026-12-15").filter(
      (p) => p.inventariable,
    )) {
      const familia = familiaDeProducto(producto.descripcion);
      expect(familia, producto.descripcion).not.toBe(FAMILIA_SIN_CLASIFICAR);
      expect(FAMILIAS).toContain(familia);
    }
  });

  it("gana el prefijo más largo y no importan acentos ni mayúsculas", () => {
    expect(familiaDeProducto('Tubo conduit PVC 3/4"')).toBe("Eléctrico");
    expect(familiaDeProducto('Tubo PVC hidráulico 1/2"')).toBe("Tubería y plomería");
    expect(familiaDeProducto("LÁMINA galvanizada")).toBe("Acero y estructura");
    expect(familiaDeProducto("Proyecto ejecutivo")).toBe(FAMILIA_SIN_CLASIFICAR);
  });
});
