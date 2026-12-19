import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar, CuentaPorPagar } from "./dominio/tipos";
import { alertasCuentasPorCobrar, alertasCuentasPorPagar } from "./alertas";

const HOY = "2026-12-13";

function base(id: string, vencimiento: string | undefined, saldo = 1000) {
  return {
    id,
    creadoEn: "2026-11-01T09:00:00-06:00",
    actualizadoEn: "2026-11-01T09:00:00-06:00",
    sucursalId: "suc-001",
    folio: `F-${id}`,
    descripcion: "Servicio",
    fechaEmision: "2026-10-01",
    fechaVencimiento: vencimiento,
    subtotal: 1000,
    iva: 0,
    total: 1000,
    pagado: 1000 - saldo,
    saldo,
    moneda: "MXN" as const,
    cancelada: false,
    origen: "MANUAL" as const,
  };
}

const porCobrar = (id: string, vencimiento: string, saldo = 1000): CuentaPorCobrar => ({
  ...base(id, vencimiento, saldo),
  clienteId: "cli-1",
});
const porPagar = (id: string, vencimiento: string, saldo = 1000): CuentaPorPagar => ({
  ...base(id, vencimiento, saldo),
  proveedorId: "prv-1",
});

describe("alertas de cuentas por cobrar", () => {
  it("una vencida hace 40 días sale URGENTE; una de 10 días, ATENCION; una pagada no sale", () => {
    const alertas = alertasCuentasPorCobrar(
      [
        porCobrar("a", "2026-11-03"),
        porCobrar("b", "2026-12-03"),
        porCobrar("c", "2026-11-03", 0),
        porCobrar("d", "2026-12-20"),
      ],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["finanzas.cuenta-por-cobrar-vencida:a", "URGENTE"],
      ["finanzas.cuenta-por-cobrar-vencida:b", "ATENCION"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/finanzas/cuentas-por-cobrar?id=a",
      permiso: "finanzas.cuentas-por-cobrar.ver",
      fecha: "2026-11-03",
      sucursalId: "suc-001",
    });
  });
});

describe("alertas de cuentas por pagar", () => {
  it("vence en 7 días o menos sale ATENCION y vencida sale URGENTE", () => {
    const alertas = alertasCuentasPorPagar(
      [
        porPagar("a", "2026-12-20"),
        porPagar("b", "2026-12-21"),
        porPagar("c", "2026-12-01"),
        porPagar("d", "2026-12-15", 0),
      ],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["finanzas.cuenta-por-pagar-por-vencer:a", "ATENCION"],
      ["finanzas.cuenta-por-pagar-por-vencer:c", "URGENTE"],
    ]);
  });

  it("una cancelada no sale", () => {
    expect(
      alertasCuentasPorPagar([{ ...porPagar("a", "2026-12-01"), cancelada: true }], HOY),
    ).toEqual([]);
  });
});
