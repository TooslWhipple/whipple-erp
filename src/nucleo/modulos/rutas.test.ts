import { describe, expect, it } from "vitest";

import { MODULOS_ORIGINALES } from "@/modulos/pruebas";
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
    expect(
      resolverRuta("/finanzas/cuentas-por-cobrar?id=x", MODULOS)?.item.etiqueta,
    ).toBe("Cuentas por cobrar");
    expect(
      resolverRuta("/finanzas/cuentas-por-cobrar/#fila", MODULOS)?.item.etiqueta,
    ).toBe("Cuentas por cobrar");
    expect(resolverRuta("/obrajes?id=x", MODULOS)).toBeUndefined();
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
      "inventario.danados.ver",
      "inventario.danados.crear",
      "inventario.danados.editar",
      "inventario.danados.avanzar",
      "inventario.cobertura.ver",
      "inventario.reposicion.ver",
      "inventario.reposicion.solicitar",
      "inventario.reposicion.autorizar",
      "inventario.cascos.ver",
      "inventario.cascos.crear",
    ]);
  });

  it("* vale un segmento", () => {
    const ver = expandirPatrones(["catalogos.*.ver"], MODULOS);
    expect(ver).toEqual([
      "catalogos.clientes.ver",
      "catalogos.proveedores.ver",
      "catalogos.productos.ver",
      "catalogos.categorias.ver",
      "catalogos.cliente-360.ver",
      "catalogos.identidad.ver",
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

  it("un patrón de un módulo que aún no tiene manifiesto expande a vacío sin error", () => {
    expect(
      expandirPatrones(["mapas.*", "bandeja.pendientes.ver"], MODULOS_ORIGINALES),
    ).toEqual([]);
    expect(expandirPatrones(["bandeja.pendientes.ver"], MODULOS)).toEqual([
      "bandeja.pendientes.ver",
    ]);
  });
});
