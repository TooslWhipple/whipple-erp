import { describe, expect, it } from "vitest";

import {
  estadoDeDiscrepancia,
  hayDiscrepanciaAbierta,
  resumenDeFacturacion,
} from "../dominio/discrepancias";
import { semillaCuentasPorPagar } from "./semillas";
import { semillaDocumentosDeProveedor } from "./semillas-discrepancias";

const HOY = "2026-12-15";
const documentos = semillaDocumentosDeProveedor(HOY);
const deOrden = semillaCuentasPorPagar(HOY).filter((c) => c.origen === "ORDEN_COMPRA");

/** El resumen de cada orden con documentos: lo recibido de una orden completa es el total de su cuenta. */
function resumenes() {
  return deOrden.flatMap((cuenta) => {
    const propios = documentos.filter((d) => d.ordenId === cuenta.origenId);
    return propios.length === 0
      ? []
      : [{ cuenta, resumen: resumenDeFacturacion(propios, cuenta.total) }];
  });
}

describe("semilla de documentos de proveedor", () => {
  it("parte de las órdenes de las cuentas por pagar ORDEN_COMPRA, con su folio y proveedor", () => {
    expect(documentos.length).toBeGreaterThanOrEqual(14);
    expect(documentos.length).toBeLessThanOrEqual(300);
    for (const documento of documentos) {
      const cuenta = deOrden.find((c) => c.origenId === documento.ordenId);
      expect(cuenta, documento.ordenId).toBeDefined();
      expect(documento.proveedorId).toBe(cuenta?.proveedorId);
      expect(documento.sucursalId).toBe(cuenta?.sucursalId);
      if (documento.tipo === "FACTURA") {
        expect(documento.folio).toBe(cuenta?.folio);
      }
    }
    expect(new Set(documentos.map((d) => d.id)).size).toBe(documentos.length);
  });

  it("trae órdenes que coinciden con el total de la cuenta, facturadas de más, de menos y una con nota de crédito", () => {
    const todos = resumenes();
    expect(todos.length).toBeGreaterThanOrEqual(12);
    const coinciden = todos.filter(
      ({ resumen }) => resumen.totalFacturado === resumen.totalRecibido,
    );
    expect(coinciden.length).toBeGreaterThanOrEqual(4);
    expect(todos.some(({ resumen }) => resumen.discrepancia > 0)).toBe(true);
    expect(todos.some(({ resumen }) => resumen.discrepancia < 0)).toBe(true);
    const conNota = todos.filter(({ resumen }) => resumen.totalNotasDeCredito > 0);
    expect(conNota).toHaveLength(1);
    expect(estadoDeDiscrepancia(conNota[0].resumen)).toBe("CONCILIADA");
  });

  it("el proveedor del portal tiene al menos dos órdenes con documento y una con discrepancia abierta", () => {
    const delPortal = resumenes().filter(
      ({ cuenta }) => cuenta.proveedorId === "prov-0004",
    );
    expect(delPortal.length).toBeGreaterThanOrEqual(2);
    expect(delPortal.some(({ resumen }) => hayDiscrepanciaAbierta(resumen))).toBe(true);
  });

  it("se arma igual con otras fechas", () => {
    expect(semillaDocumentosDeProveedor("2027-01-03").length).toBeGreaterThanOrEqual(14);
    expect(semillaDocumentosDeProveedor(HOY)).toEqual(documentos);
  });
});
