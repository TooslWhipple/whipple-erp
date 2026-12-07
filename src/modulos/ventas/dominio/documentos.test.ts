import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";
import { crearPrng } from "@/nucleo/prng";

import {
  cuentasPorFactura,
  estadoVisibleCotizacion,
  importePartida,
  semillaDeTexto,
  totalesDeDocumento,
  transicionValidaCotizacion,
  transicionValidaPedido,
  uuidDeFactura,
} from "./documentos";
import type { PartidaVenta } from "./tipos";

const HOY = "2026-12-07";

function partida(cambios: Partial<PartidaVenta> = {}): PartidaVenta {
  return {
    descripcion: "Cemento gris 50 kg",
    cantidad: 3,
    unidad: "PZA",
    precioUnitario: 100.5,
    descuento: 0,
    ...cambios,
  };
}

describe("totales de documento", () => {
  it("calcula importe neto con descuento", () => {
    expect(importePartida(partida({ descuento: 10 }))).toBe(271.35);
  });

  it("cumple total = (subtotal − descuento) + iva, ya redondeado", () => {
    const totales = totalesDeDocumento(
      [partida({ descuento: 10 }), partida({ cantidad: 1, precioUnitario: 0.33 })],
      TASA_IVA,
    );
    expect(totales.subtotal).toBe(301.83);
    expect(totales.descuento).toBe(30.15);
    expect(totales.iva).toBe(43.47);
    expect(totales.total).toBe(315.15);
  });

  it("con tasa 0 no lleva IVA", () => {
    expect(totalesDeDocumento([partida()], 0).iva).toBe(0);
  });
});

describe("uuidDeFactura", () => {
  it("da el mismo UUID con la misma semilla", () => {
    const semilla = semillaDeTexto("A-2026-0001");
    expect(uuidDeFactura(crearPrng(semilla))).toBe(uuidDeFactura(crearPrng(semilla)));
  });

  it("da UUID distintos con semillas distintas", () => {
    expect(uuidDeFactura(crearPrng(semillaDeTexto("A-2026-0001")))).not.toBe(
      uuidDeFactura(crearPrng(semillaDeTexto("A-2026-0002"))),
    );
  });

  it("tiene formato de UUID", () => {
    expect(uuidDeFactura(crearPrng(7))).toMatch(
      /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/,
    );
  });
});

describe("estados de cotización y pedido", () => {
  it("una enviada con vigencia pasada se ve vencida; un borrador no", () => {
    expect(
      estadoVisibleCotizacion({ estado: "ENVIADA", vigencia: "2026-12-06" }, HOY),
    ).toBe("VENCIDA");
    expect(estadoVisibleCotizacion({ estado: "ENVIADA", vigencia: HOY }, HOY)).toBe(
      "ENVIADA",
    );
    expect(
      estadoVisibleCotizacion({ estado: "BORRADOR", vigencia: "2026-12-01" }, HOY),
    ).toBe("BORRADOR");
  });

  it("una vencida no se acepta, pero se puede rechazar", () => {
    const vencida = { estado: "ENVIADA" as const, vigencia: "2026-12-01" };
    expect(transicionValidaCotizacion(vencida, "ACEPTADA", HOY)).toBe(false);
    expect(transicionValidaCotizacion(vencida, "RECHAZADA", HOY)).toBe(true);
  });

  it("un borrador solo se envía", () => {
    const borrador = { estado: "BORRADOR" as const, vigencia: "2026-12-30" };
    expect(transicionValidaCotizacion(borrador, "ENVIADA", HOY)).toBe(true);
    expect(transicionValidaCotizacion(borrador, "ACEPTADA", HOY)).toBe(false);
  });

  it("un pedido cancelado no cambia; uno facturado vuelve a abierto", () => {
    expect(transicionValidaPedido("CANCELADO", "ABIERTO")).toBe(false);
    expect(transicionValidaPedido("FACTURADO", "ABIERTO")).toBe(true);
    expect(transicionValidaPedido("ABIERTO", "FACTURADO")).toBe(true);
  });
});

describe("cuentasPorFactura", () => {
  it("indexa por `origenId` solo las cuentas de facturas de venta", () => {
    const deFactura = {
      id: "cxc-1",
      origen: "FACTURA_VENTA" as const,
      origenId: "fac-1",
    };
    const manual = { id: "cxc-2", origen: "MANUAL" as const, origenId: "fac-2" };
    const sinOrigen = {
      id: "cxc-3",
      origen: "FACTURA_VENTA" as const,
      origenId: undefined,
    };
    const cuentas = cuentasPorFactura([deFactura, manual, sinOrigen]);
    expect([...cuentas.entries()]).toEqual([["fac-1", deFactura]]);
  });
});
