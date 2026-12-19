import { describe, expect, it } from "vitest";

import {
  cuentasRecuperables,
  faltantesDeRecuperacion,
  transicionHojaValida,
  type HojaDeRecuperacion,
} from "./hojas-recuperacion";
import type { CuentaPorCobrar } from "./tipos";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00";

function cuenta(id: string, cambios: Partial<CuentaPorCobrar> = {}): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: `A-${id}`,
    descripcion: "Venta",
    fechaEmision: "2026-10-01",
    fechaVencimiento: "2026-11-01",
    subtotal: 1_000,
    iva: 0,
    total: 1_000,
    pagado: 0,
    saldo: 1_000,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId: "cli-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function hoja(
  cuentaId: string,
  estado: HojaDeRecuperacion["estado"],
): HojaDeRecuperacion {
  return {
    id: `hoj-${cuentaId}`,
    sucursalId: "suc-001",
    folio: "HR-2026-0001",
    tipo: "SALDO",
    origen: "COBRANZA",
    cuentaId,
    clienteId: "cli-1",
    concepto: "Saldo vencido",
    monto: 1_000,
    estado,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("hojas de recuperación", () => {
  it("solo es recuperable la vencida, en pesos, con saldo y sin hoja abierta", () => {
    const recuperables = cuentasRecuperables(
      [
        cuenta("libre"),
        cuenta("programada"),
        cuenta("usd", { moneda: "USD" }),
        cuenta("vigente", { fechaVencimiento: "2026-12-31" }),
        cuenta("pagada", { saldo: 0 }),
        cuenta("cerrada"),
      ],
      [hoja("programada", "PROGRAMADA"), hoja("cerrada", "RECUPERADA")],
      HOY,
    );
    expect(recuperables.map((c) => c.id)).toEqual(["libre", "cerrada"]);
  });

  it("de recuperada no se pasa a programada", () => {
    expect(transicionHojaValida("PENDIENTE", "PROGRAMADA")).toBe(true);
    expect(transicionHojaValida("PROGRAMADA", "RECUPERADA")).toBe(true);
    expect(transicionHojaValida("RECUPERADA", "PROGRAMADA")).toBe(false);
    expect(transicionHojaValida("CANCELADA", "PENDIENTE")).toBe(false);
  });

  it("mercancía sin condición y un saldo mayor al de la cuenta no se recuperan", () => {
    expect(faltantesDeRecuperacion({ tipo: "MERCANCIA" }, {}, 1_000)).toHaveLength(1);
    expect(
      faltantesDeRecuperacion({ tipo: "MERCANCIA" }, { condicion: "DANADA" }, 1_000),
    ).toEqual([]);
    expect(
      faltantesDeRecuperacion({ tipo: "SALDO" }, { monto: 1_200 }, 1_000)[0],
    ).toContain("saldo");
    expect(faltantesDeRecuperacion({ tipo: "SALDO" }, { monto: 0 }, 1_000)).toHaveLength(
      1,
    );
    expect(faltantesDeRecuperacion({ tipo: "SALDO" }, { monto: 400 }, 1_000)).toEqual([]);
  });
});
