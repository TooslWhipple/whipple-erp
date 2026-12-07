import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";

import {
  codigoDePermiso,
  expandirPatrones,
  resolverRuta,
  todosLosPermisos,
} from "./rutas";

describe("rutas y permisos", () => {
  it("codigoDePermiso arma modulo.recurso.accion", () => {
    expect(codigoDePermiso("ventas", "facturas", "emitir")).toBe(
      "ventas.facturas.emitir",
    );
  });

  it("todosLosPermisos incluye cada acción de cada recurso", () => {
    const codigos = todosLosPermisos(MODULOS);
    expect(codigos).toContain("tablero.reportes.exportar");
    expect(codigos).toContain("ventas.vendedores.ver-equipo");
    expect(codigos).toContain("administracion.modulos.editar");
  });

  it("resolverRuta usa el prefijo más largo y respeta los límites de segmento", () => {
    expect(resolverRuta("/finanzas/cuentas-por-cobrar", MODULOS)?.item.etiqueta).toBe(
      "Cuentas por cobrar",
    );
    expect(resolverRuta("/finanzas/cuentas-por-cobrar/", MODULOS)?.item.etiqueta).toBe(
      "Cuentas por cobrar",
    );
    expect(resolverRuta("/obrajes", MODULOS)).toBeUndefined();
    expect(resolverRuta("/finanzas", MODULOS)).toBeUndefined();
  });

  it("modulo.* cubre todo el módulo", () => {
    const codigos = expandirPatrones(["inventario.*"], MODULOS);
    expect(codigos).toEqual([
      "inventario.existencias.ver",
      "inventario.movimientos.ver",
      "inventario.movimientos.crear",
      "inventario.almacenes.ver",
      "inventario.almacenes.crear",
      "inventario.almacenes.editar",
    ]);
  });

  it("* vale un segmento", () => {
    const ver = expandirPatrones(["catalogos.*.ver"], MODULOS);
    expect(ver).toEqual([
      "catalogos.clientes.ver",
      "catalogos.proveedores.ver",
      "catalogos.productos.ver",
      "catalogos.categorias.ver",
    ]);
    expect(expandirPatrones(["tablero.reportes.*"], MODULOS)).toEqual([
      "tablero.reportes.ver",
      "tablero.reportes.exportar",
    ]);
  });

  it("ignora códigos que no existen y no repite", () => {
    expect(
      expandirPatrones(
        ["ventas.facturas.emitir", "ventas.facturas.*", "no.existe.ver"],
        MODULOS,
      ),
    ).toEqual([
      "ventas.facturas.ver",
      "ventas.facturas.emitir",
      "ventas.facturas.cancelar",
    ]);
  });
});
