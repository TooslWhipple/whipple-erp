import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import type { CuentaPorCobrar } from "@/modulos/finanzas";

import { cuentasPorFactura } from "../dominio/documentos";
import type { FacturaVenta } from "../dominio/tipos";
import { estadoDeCobro, facturasVisibles, kpisDelMes } from "./agregados";

const HOY = "2026-12-07";

function factura(cambios: Partial<FacturaVenta> = {}): FacturaVenta {
  return {
    id: "fac-0001",
    sucursalId: "suc-001",
    serie: "A",
    folio: "A-2026-0001",
    fecha: "2026-12-02",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    partidas: [],
    tasaIva: TASA_IVA,
    subtotal: 1_000,
    descuento: 0,
    iva: 160,
    total: 1_160,
    moneda: "MXN",
    uuid: "UUID",
    estado: "VIGENTE",
    creadoEn: "2026-12-02T10:00:00",
    actualizadoEn: "2026-12-02T10:00:00",
    ...cambios,
  };
}

function cuenta(cambios: Partial<CuentaPorCobrar> = {}): CuentaPorCobrar {
  return {
    id: "cxc-0001",
    sucursalId: "suc-001",
    clienteId: "cli-0001",
    folio: "A-2026-0001",
    descripcion: "Factura",
    fechaEmision: "2026-12-02",
    fechaVencimiento: "2027-01-01",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    origenId: "fac-0001",
    creadoEn: "2026-12-02T10:00:00",
    actualizadoEn: "2026-12-02T10:00:00",
    ...cambios,
  };
}

describe("facturación", () => {
  it("el estado de cobro de una factura es el de su cuenta por cobrar", () => {
    const cuentas = cuentasPorFactura([
      cuenta(),
      cuenta({ id: "cxc-2", origenId: "fac-2", pagado: 1_160, saldo: 0 }),
      cuenta({ id: "cxc-3", origenId: "fac-3", pagado: 100, saldo: 1_060 }),
      cuenta({ id: "cxc-4", origenId: "fac-4", fechaVencimiento: "2026-11-30" }),
    ]);
    expect(estadoDeCobro(factura(), cuentas, HOY)).toBe("PENDIENTE");
    expect(estadoDeCobro(factura({ id: "fac-2" }), cuentas, HOY)).toBe("PAGADA");
    expect(estadoDeCobro(factura({ id: "fac-3" }), cuentas, HOY)).toBe("PARCIAL");
    expect(estadoDeCobro(factura({ id: "fac-4" }), cuentas, HOY)).toBe("VENCIDA");
    expect(estadoDeCobro(factura({ id: "fac-9" }), cuentas, HOY)).toBeNull();
  });

  it("ignora cuentas que no vienen de una factura de venta", () => {
    const cuentas = cuentasPorFactura([cuenta({ origen: "MANUAL" })]);
    expect(estadoDeCobro(factura(), cuentas, HOY)).toBeNull();
  });

  it("los KPIs del mes no cuentan facturas canceladas ni de otros meses", () => {
    const cuentas = cuentasPorFactura([
      cuenta(),
      cuenta({ id: "cxc-2", origenId: "fac-2", pagado: 500, saldo: 660 }),
    ]);
    const kpis = kpisDelMes(
      [
        factura(),
        factura({ id: "fac-2" }),
        factura({ id: "fac-3", estado: "CANCELADA", total: 9_999 }),
        factura({ id: "fac-4", fecha: "2026-11-30", total: 5_000 }),
      ],
      cuentas,
      HOY,
    );
    expect(kpis).toEqual({
      facturado: 2_320,
      facturas: 2,
      ticketPromedio: 1_160,
      porCobrar: 1_820,
    });
  });

  it("el ticket promedio es cero sin facturas", () => {
    expect(kpisDelMes([], new Map(), HOY).ticketPromedio).toBe(0);
  });

  it("un vendedor sin ver-equipo solo ve las suyas", () => {
    const facturas = [factura(), factura({ id: "fac-2", vendedorId: "usr-011" })];
    expect(
      facturasVisibles(facturas, { usuarioId: "usr-011", verEquipo: false }, "todos"),
    ).toHaveLength(1);
  });
});
