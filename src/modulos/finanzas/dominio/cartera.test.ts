import { describe, expect, it } from "vitest";

import { antiguedadSaldos, deudores, kpisCartera } from "./cartera";
import type { CuentaPorCobrar } from "./tipos";

const HOY = "2026-12-07";

let consecutivo = 0;

function cuenta(cambios: Partial<CuentaPorCobrar>): CuentaPorCobrar {
  consecutivo += 1;
  const total = cambios.total ?? 1000;
  const pagado = cambios.pagado ?? 0;
  return {
    id: `cxc-${consecutivo}`,
    creadoEn: "2026-10-01T09:00:00",
    actualizadoEn: "2026-10-01T09:00:00",
    sucursalId: "suc-001",
    folio: `M-2026-${consecutivo}`,
    descripcion: "Prueba",
    fechaEmision: "2026-10-01",
    subtotal: total,
    iva: 0,
    total,
    pagado,
    saldo: total - pagado,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-0001",
    ...cambios,
  };
}

describe("antiguedadSaldos", () => {
  it("devuelve los cinco rangos aunque estén vacíos", () => {
    const rangos = antiguedadSaldos([], HOY);
    expect(rangos.map((r) => r.rango)).toEqual([
      "CORRIENTE",
      "1-30",
      "31-60",
      "61-90",
      "+90",
    ]);
    expect(rangos.every((r) => r.cuentas === 0 && r.monto === 0)).toBe(true);
  });

  it("coloca una cuenta sin vencimiento en corriente y las vencidas por días", () => {
    const rangos = antiguedadSaldos(
      [
        cuenta({ total: 100, fechaVencimiento: undefined }),
        cuenta({ total: 200, fechaVencimiento: "2026-12-01" }),
        cuenta({ total: 300, fechaVencimiento: "2026-08-01" }),
        cuenta({ total: 400, fechaVencimiento: "2026-11-01", cancelada: true }),
        cuenta({ total: 500, fechaVencimiento: "2026-11-01", moneda: "USD" }),
        cuenta({ total: 600, pagado: 600, fechaVencimiento: "2026-11-01" }),
      ],
      HOY,
    );
    const porRango = Object.fromEntries(rangos.map((r) => [r.rango, r]));
    expect(porRango.CORRIENTE).toMatchObject({ cuentas: 1, monto: 100 });
    expect(porRango["1-30"]).toMatchObject({ cuentas: 1, monto: 200 });
    expect(porRango["+90"]).toMatchObject({ cuentas: 1, monto: 300 });
    expect(porRango["31-60"].cuentas).toBe(0);
  });
});

describe("kpisCartera", () => {
  it("excluye canceladas, cuenta aparte las USD e incluye las saldadas en facturado y cobrado", () => {
    const kpis = kpisCartera(
      [
        cuenta({ total: 1000, pagado: 1000 }),
        cuenta({ total: 500, pagado: 200, fechaVencimiento: "2026-11-30" }),
        cuenta({ total: 300, fechaVencimiento: "2026-12-10" }),
        cuenta({ total: 9999, cancelada: true }),
        cuenta({ total: 700, moneda: "USD" }),
      ],
      HOY,
    );
    expect(kpis).toEqual({
      facturado: 1800,
      saldo: 600,
      pagado: 1200,
      vencido: 300,
      cuentasVencidas: 1,
      porVencer: 300,
      cuentasPorVencer: 1,
      fueraDeMoneda: 1,
    });
  });
});

describe("deudores", () => {
  it("ordena por saldo vencido, deja fuera al que no debe vencido y toma el atraso mayor", () => {
    const lista = deudores(
      [
        cuenta({ clienteId: "cli-A", total: 100, fechaVencimiento: "2026-12-01" }),
        cuenta({ clienteId: "cli-A", total: 150, fechaVencimiento: "2026-11-07" }),
        cuenta({ clienteId: "cli-B", total: 900, fechaVencimiento: "2026-12-06" }),
        cuenta({ clienteId: "cli-C", total: 5000, fechaVencimiento: "2027-01-01" }),
      ],
      HOY,
    );
    expect(lista).toEqual([
      { terceroId: "cli-B", saldoVencido: 900, diasDeAtraso: 1 },
      { terceroId: "cli-A", saldoVencido: 250, diasDeAtraso: 30 },
    ]);
  });
});
