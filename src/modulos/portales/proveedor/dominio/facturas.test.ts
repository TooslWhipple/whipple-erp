import { describe, expect, it } from "vitest";

import { estadoDeDiscrepancia, resumenDeFacturacion } from "@/modulos/finanzas";

import { cobrosDeProveedor, facturacionPorPedido, facturasDeProveedor } from "./facturas";
import {
  OTRO_PROVEEDOR,
  PROVEEDOR,
  unaCuenta,
  unaOrden,
  unDocumento,
  unPago,
} from "./fixtures";

const HOY = "2026-12-07";

/** `ord-1` recibida por completo: 1,000 más 160 de IVA. */
const recibida = unaOrden({
  cuentaPorPagarId: "cxp-1",
  partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
});

describe("facturas del proveedor", () => {
  it("excluye la cuenta cancelada y la ajena, y ordena por vencimiento", () => {
    const cuentas = [
      unaCuenta({ id: "cxp-1", folio: "FP-1", fechaVencimiento: "2026-12-31" }),
      unaCuenta({ id: "cxp-2", folio: "FP-2", fechaVencimiento: "2026-12-01" }),
      unaCuenta({ id: "cxp-3", folio: "FP-3", cancelada: true }),
      unaCuenta({ id: "cxp-4", folio: "FP-4", proveedorId: OTRO_PROVEEDOR }),
      unaCuenta({ id: "cxp-5", folio: "FP-5", fechaVencimiento: undefined }),
    ];
    const filas = facturasDeProveedor(cuentas, [recibida], PROVEEDOR, HOY);
    expect(filas.map((f) => f.id)).toEqual(["cxp-2", "cxp-1", "cxp-5"]);
    expect(filas[0].estado).toBe("VENCIDA");
    expect(filas[1]).toMatchObject({ folioOrden: "OC-2026-0001", estado: "PENDIENTE" });
    expect(filas[1]).not.toHaveProperty("notas");
    expect(filas[1]).not.toHaveProperty("sucursalId");
  });

  it("los cobros son solo los pagos de tipo PAGO de sus cuentas, sin registradoPor ni cuentaBancariaId", () => {
    const cuentas = [
      unaCuenta(),
      unaCuenta({ id: "cxp-2", proveedorId: OTRO_PROVEEDOR }),
    ];
    const pagos = [
      unPago({ id: "pag-1", fecha: "2026-12-02" }),
      unPago({ id: "pag-2", fecha: "2026-12-06" }),
      unPago({ id: "pag-3", cuentaId: "cxp-2" }),
      unPago({ id: "pag-4", tipo: "COBRO" }),
    ];
    const cobros = cobrosDeProveedor(pagos, cuentas, PROVEEDOR);
    expect(cobros.map((c) => c.id)).toEqual(["pag-2", "pag-1"]);
    for (const cobro of cobros) {
      expect(cobro).not.toHaveProperty("registradoPor");
      expect(cobro).not.toHaveProperty("cuentaBancariaId");
      expect(cobro.folioFactura).toBe("FP-1");
    }
  });

  it("una factura y una nota de crédito que igualan lo recibido salen «Conciliada»", () => {
    const documentos = [
      unDocumento({ total: 1260 }),
      unDocumento({ id: "doc-2", tipo: "NOTA_DE_CREDITO", folio: "NC-1", total: 100 }),
    ];
    const [fila] = facturacionPorPedido([recibida], documentos, PROVEEDOR);
    expect(fila).toMatchObject({
      folio: "OC-2026-0001",
      facturado: 1260,
      notasDeCredito: 100,
      recibido: 1160,
      diferencia: 0,
      estado: "CONCILIADA",
    });
    expect(fila.documentos.map((d) => d.folio)).toEqual(["F-1", "NC-1"]);
  });

  it("con una factura de más sale «Con diferencia» (estado PENDIENTE del 07)", () => {
    const documentos = [unDocumento({ total: 1300 })];
    const [fila] = facturacionPorPedido([recibida], documentos, PROVEEDOR);
    const resumen = resumenDeFacturacion(documentos, 1160);
    expect(fila.diferencia).toBe(resumen.discrepancia);
    expect(fila.estado).toBe(estadoDeDiscrepancia(resumen));
    expect(fila.estado).toBe("PENDIENTE");
  });

  it("solo salen las órdenes suyas con documentos", () => {
    const ordenes = [
      recibida,
      unaOrden({ id: "ord-2", folio: "OC-2026-0002" }),
      unaOrden({ id: "ord-3", proveedorId: OTRO_PROVEEDOR }),
    ];
    const documentos = [unDocumento(), unDocumento({ id: "doc-3", ordenId: "ord-3" })];
    expect(
      facturacionPorPedido(ordenes, documentos, PROVEEDOR).map((f) => f.ordenId),
    ).toEqual(["ord-1"]);
  });
});
