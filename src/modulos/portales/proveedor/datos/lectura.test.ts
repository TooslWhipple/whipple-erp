import { beforeEach, describe, expect, it } from "vitest";

import { repoProveedores } from "@/modulos/catalogos";
import { repoOrdenesCompra } from "@/modulos/compras";
import { repoCuentasPorPagar, repoPagos } from "@/modulos/finanzas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import type { OpcionesDelPortal } from "../dominio/tipos";
import { leerDatosDelPortal } from "./lectura";

const HOY = "2026-12-07";
/** El proveedor demo del portal (C7). */
const PROVEEDOR_DEMO = "prov-0004";
/** Un contratista: sin órdenes de compra. */
const CONTRATISTA = "prov-0001";

const PRENDIDAS: OpcionesDelPortal = {
  pedidosYBackorder: true,
  mercanciaDanada: true,
  discrepanciasDeFacturas: true,
  scorecardDeProveedores: true,
};
const APAGADAS: OpcionesDelPortal = {
  pedidosYBackorder: false,
  mercanciaDanada: false,
  discrepanciasDeFacturas: false,
  scorecardDeProveedores: false,
};

/** Campos que nunca llegan al portal (decisión 10). */
const PROHIBIDOS = [
  "proyectoId",
  "emitidaPor",
  "notas",
  "sucursalId",
  "almacenId",
  "registradoPor",
  "usuarioId",
  "adjuntos",
  "cuentaBancariaId",
  "clase",
  "precioVsLista",
  "costo",
];

/** Todas las claves de un valor, a cualquier profundidad. */
function clavesDe(valor: unknown): Set<string> {
  const claves = new Set<string>();
  const visitar = (v: unknown) => {
    if (Array.isArray(v)) {
      v.forEach(visitar);
    } else if (v !== null && typeof v === "object") {
      for (const [clave, interior] of Object.entries(v)) {
        claves.add(clave);
        visitar(interior);
      }
    }
  };
  visitar(valor);
  return claves;
}

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("lectura del portal con las semillas", () => {
  it("prov-0004 trae sus 3 pedidos, etapas, daños, documentos con diferencia y su scorecard, sin filas ajenas", async () => {
    const datos = await leerDatosDelPortal(PROVEEDOR_DEMO, HOY, PRENDIDAS);
    expect(datos.proveedor).toEqual({
      id: PROVEEDOR_DEMO,
      nombre: (await repoProveedores.obtener(PROVEEDOR_DEMO))?.nombre,
    });

    const ordenesDelProveedor = (await repoOrdenesCompra.listarTodas()).filter(
      (o) => o.proveedorId === PROVEEDOR_DEMO,
    );
    expect(datos.pedidos.map((p) => p.id).sort()).toEqual(
      ["oc-cxp-0008", "oc-cxp-0020", "oc-emi-0004"].sort(),
    );
    expect(datos.pedidos.map((p) => p.id).sort()).toEqual(
      ordenesDelProveedor.map((o) => o.id).sort(),
    );
    expect(datos.pedidos.some((p) => p.seguimiento !== undefined)).toBe(true);

    expect(datos.danos?.TODOS.length).toBeGreaterThan(0);
    expect(datos.facturacion?.length).toBeGreaterThan(0);
    expect(datos.facturacion?.some((f) => f.estado === "PENDIENTE")).toBe(true);
    expect(
      datos.facturacion?.every((f) =>
        ordenesDelProveedor.some((o) => o.id === f.ordenId),
      ),
    ).toBe(true);
    expect(datos.scorecard).toBeDefined();

    const cuentasPropias = new Set(
      (await repoCuentasPorPagar.listarTodas())
        .filter((c) => c.proveedorId === PROVEEDOR_DEMO)
        .map((c) => c.id),
    );
    expect(datos.facturas.length).toBeGreaterThan(0);
    expect(datos.facturas.every((f) => cuentasPropias.has(f.id))).toBe(true);
    const pagosPropios = new Set(
      (await repoPagos.listarTodas())
        .filter((p) => cuentasPropias.has(p.cuentaId))
        .map((p) => p.id),
    );
    expect(datos.cobros.length).toBeGreaterThan(0);
    expect(datos.cobros.every((c) => pagosPropios.has(c.id))).toBe(true);

    const claves = clavesDe(datos);
    for (const prohibido of PROHIBIDOS) {
      expect(claves.has(prohibido), prohibido).toBe(false);
    }
  });

  it("el pedido emitido y atrasado de prov-0004 sale en las entregas programadas", async () => {
    const datos = await leerDatosDelPortal(PROVEEDOR_DEMO, HOY, PRENDIDAS);
    const emitida = datos.pedidos.find((p) => p.id === "oc-emi-0004");
    expect(emitida?.abierto).toBe(true);
    expect(emitida?.seguimiento?.retraso).toBeGreaterThan(0);
    expect(emitida?.bitacora.length).toBeGreaterThan(0);
    const [primera] = datos.entregas;
    expect(primera.atrasada).toBe(true);
    expect(primera.pedidos.map((p) => p.id)).toContain("oc-emi-0004");
  });

  it("el saldo final del estado de cuenta es el total a cobrar", async () => {
    const datos = await leerDatosDelPortal(PROVEEDOR_DEMO, HOY, PRENDIDAS);
    expect(datos.estadoDeCuenta.saldoFinal).toBe(datos.inicio.totalACobrar);
    expect(datos.inicio.cargos).toBe(datos.resumenDeDanos?.cargoPendiente);
    const sinDanos = await leerDatosDelPortal(PROVEEDOR_DEMO, HOY, APAGADAS);
    expect(sinDanos.estadoDeCuenta.saldoFinal).toBe(sinDanos.inicio.totalACobrar);
  });

  it("con las cuatro soluciones apagadas no hay daños, etapas, documentos ni scorecard", async () => {
    const datos = await leerDatosDelPortal(PROVEEDOR_DEMO, HOY, APAGADAS);
    expect(datos.pedidos).toHaveLength(3);
    expect(datos.pedidos.every((p) => p.seguimiento === undefined && !p.avisable)).toBe(
      true,
    );
    expect(datos.danos).toBeUndefined();
    expect(datos.resumenDeDanos).toBeUndefined();
    expect(datos.facturacion).toBeUndefined();
    expect(datos.scorecard).toBeUndefined();
    expect(datos.inicio.cargos).toBeUndefined();
    expect(datos.estadoDeCuenta.movimientos.some((m) => m.tipo.startsWith("CARGO"))).toBe(
      false,
    );
  });

  it("un contratista (prov-0001) no trae pedidos ni daños", async () => {
    const datos = await leerDatosDelPortal(CONTRATISTA, HOY, PRENDIDAS);
    expect(datos.pedidos).toEqual([]);
    expect(datos.danos?.TODOS).toEqual([]);
    expect(datos.catalogo).toEqual([]);
    expect(datos.entregas).toEqual([]);
  });

  it("un proveedor que no está en el catálogo se rechaza", async () => {
    await expect(leerDatosDelPortal("prov-9999", HOY, PRENDIDAS)).rejects.toThrow(
      "catálogo",
    );
  });
});
