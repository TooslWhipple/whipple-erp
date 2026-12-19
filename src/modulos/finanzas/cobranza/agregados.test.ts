import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar } from "../dominio/tipos";
import { cobradoHoyPorForma, cuentasElegibles, ticketsDelDia } from "./agregados";

const HOY = "2026-12-15";

function cuenta(id: string, extra: Partial<CuentaPorCobrar>): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: `A-2026-${id.slice(-4)}`,
    descripcion: "Venta",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-20",
    subtotal: 1_000,
    iva: 0,
    total: 1_000,
    pagado: 0,
    saldo: 1_000,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-0001",
    creadoEn: "2026-12-01T09:00:00",
    actualizadoEn: "2026-12-01T09:00:00",
    ...extra,
  };
}

describe("cobranza multiforma", () => {
  it("el cobrado de hoy se agrupa por forma de pago", () => {
    const total = cobradoHoyPorForma(
      [
        { fecha: HOY, forma: "EFECTIVO", monto: 100 },
        { fecha: HOY, forma: "EFECTIVO", monto: 50.5 },
        { fecha: HOY, forma: "CHEQUE", monto: 400 },
        { fecha: "2026-12-14", forma: "TARJETA", monto: 999 },
      ],
      HOY,
    );
    expect(total).toEqual({ EFECTIVO: 150.5, TRANSFERENCIA: 0, TARJETA: 0, CHEQUE: 400 });
  });

  it("las cuentas elegibles son las de ese cliente con saldo, en pesos y vigentes", () => {
    const elegibles = cuentasElegibles(
      [
        cuenta("cxc-0001", { fechaVencimiento: "2026-12-25" }),
        cuenta("cxc-0002", { fechaVencimiento: "2026-12-10" }),
        cuenta("cxc-0003", { saldo: 0 }),
        cuenta("cxc-0004", { moneda: "USD" }),
        cuenta("cxc-0005", { cancelada: true }),
        cuenta("cxc-0006", { clienteId: "cli-0002" }),
      ],
      "cli-0001",
    );
    expect(elegibles.map((c) => c.id)).toEqual(["cxc-0002", "cxc-0001"]);
    expect(cuentasElegibles([cuenta("cxc-0001", {})], undefined)).toEqual([]);
  });

  it("los tickets del día salen del más reciente al más antiguo", () => {
    const tickets = ticketsDelDia(
      [
        { id: "a", fecha: HOY, emitidoEn: `${HOY}T09:00:00` },
        { id: "b", fecha: HOY, emitidoEn: `${HOY}T12:00:00` },
        { id: "c", fecha: "2026-12-14", emitidoEn: "2026-12-14T18:00:00" },
      ],
      HOY,
    );
    expect(tickets.map((t) => t.id)).toEqual(["b", "a"]);
  });
});
