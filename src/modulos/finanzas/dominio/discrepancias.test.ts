import { describe, expect, it } from "vitest";

import {
  documentosLigables,
  estadoDeDiscrepancia,
  hayDiscrepanciaAbierta,
  resumenDeFacturacion,
} from "./discrepancias";
import type { FacturaSat } from "./tipos";

function factura(id: string, extra: Partial<FacturaSat> = {}): FacturaSat {
  return {
    id,
    tipo: "RECIBIDA",
    uuid: `uuid-${id}`,
    folio: `F-${id}`,
    fecha: "2026-12-01",
    rfcEmisor: "AVM010101AB1",
    nombreEmisor: "Aceros y Varillas Monterrey",
    rfcReceptor: "GDE010101AA1",
    nombreReceptor: "Grupo Demo",
    concepto: "Varilla",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    moneda: "MXN",
    estado: "NUEVA",
    creadoEn: "2026-12-01T09:00:00",
    actualizadoEn: "2026-12-01T09:00:00",
    ...extra,
  };
}

describe("resumenDeFacturacion", () => {
  it("una factura de 1 160 contra 1 000 recibidos deja 160 pendiente", () => {
    const resumen = resumenDeFacturacion([{ tipo: "FACTURA", total: 1_160 }], 1_000);
    expect(resumen).toEqual({
      totalFacturado: 1_160,
      totalNotasDeCredito: 0,
      totalRecibido: 1_000,
      discrepancia: 160,
    });
    expect(estadoDeDiscrepancia(resumen)).toBe("PENDIENTE");
  });

  it("con una nota de crédito de 160 la discrepancia es 0 y queda conciliada", () => {
    const resumen = resumenDeFacturacion(
      [
        { tipo: "FACTURA", total: 1_160 },
        { tipo: "NOTA_DE_CREDITO", total: 160 },
      ],
      1_000,
    );
    expect(resumen.discrepancia).toBe(0);
    expect(estadoDeDiscrepancia(resumen)).toBe("CONCILIADA");
  });

  it("una diferencia de 0.005 no abre discrepancia; una facturada de menos sí", () => {
    expect(hayDiscrepanciaAbierta({ discrepancia: 0.005 })).toBe(false);
    expect(hayDiscrepanciaAbierta({ discrepancia: -0.005 })).toBe(false);
    const deMenos = resumenDeFacturacion([{ tipo: "FACTURA", total: 900 }], 1_000);
    expect(deMenos.discrepancia).toBe(-100);
    expect(hayDiscrepanciaAbierta(deMenos)).toBe(true);
  });
});

describe("documentosLigables", () => {
  const proveedor = { rfc: "avm010101ab1" };

  it("solo las recibidas del RFC del proveedor que nadie ligó", () => {
    const ligables = documentosLigables(
      [
        factura("fsat-1"),
        factura("fsat-2"),
        factura("fsat-3", { rfcEmisor: "OTR010101AB1" }),
        factura("fsat-4", { tipo: "EMITIDA" }),
        factura("fsat-5", { estado: "DESCARTADA" }),
      ],
      [{ facturaSatId: "fsat-2" }, {}],
      proveedor,
    );
    expect(ligables.map((f) => f.id)).toEqual(["fsat-1"]);
  });

  it("una factura ya ligada a otra orden no es ligable", () => {
    expect(
      documentosLigables([factura("fsat-1")], [{ facturaSatId: "fsat-1" }], proveedor),
    ).toEqual([]);
  });
});
