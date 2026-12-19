import { describe, expect, it } from "vitest";

import {
  antiguedadSaldos,
  deudores,
  efectivoNetoAlDia,
  fraccionVencida,
  kpisCartera,
  saldoCarteraAlDia,
} from "./cartera";
import type { CuentaPorCobrar, CuentaPorPagar, Pago } from "./tipos";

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

function porPagar(cambios: Partial<CuentaPorPagar>): CuentaPorPagar {
  consecutivo += 1;
  const total = cambios.total ?? 1000;
  return {
    id: `cxp-${consecutivo}`,
    creadoEn: "2026-10-01T09:00:00",
    actualizadoEn: "2026-10-01T09:00:00",
    sucursalId: "suc-001",
    folio: `P-2026-${consecutivo}`,
    descripcion: "Prueba",
    fechaEmision: "2026-10-01",
    subtotal: total,
    iva: 0,
    total,
    pagado: 0,
    saldo: total,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    proveedorId: "prov-0001",
    ...cambios,
  };
}

function pago(
  cuentaId: string,
  monto: number,
  fecha: string,
  cambios: Partial<Pago> = {},
): Pago {
  consecutivo += 1;
  return {
    id: `pag-${consecutivo}`,
    creadoEn: `${fecha}T12:00:00`,
    actualizadoEn: `${fecha}T12:00:00`,
    sucursalId: "suc-001",
    tipo: "COBRO",
    cuentaId,
    monto,
    fecha,
    metodo: "TRANSFERENCIA",
    cuentaBancariaId: "cb-1",
    registradoPor: "usr-001",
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

describe("saldoCarteraAlDia", () => {
  it("resta a lo emitido hasta la fecha los pagos hasta la fecha, solo en pesos, vigente y de la sucursal", () => {
    const vieja = cuenta({ total: 1000, fechaEmision: "2026-11-10" });
    const nueva = cuenta({ total: 400, fechaEmision: "2026-12-03" });
    const cancelada = cuenta({
      total: 9000,
      fechaEmision: "2026-11-01",
      cancelada: true,
    });
    const dolares = cuenta({ total: 7000, fechaEmision: "2026-11-01", moneda: "USD" });
    const otra = cuenta({
      total: 5000,
      fechaEmision: "2026-11-01",
      sucursalId: "suc-002",
    });
    const cuentas = [vieja, nueva, cancelada, dolares, otra];
    const pagos = [
      pago(vieja.id, 300, "2026-11-20"),
      pago(vieja.id, 200, "2026-12-02"),
      pago(nueva.id, 400, "2026-12-05"),
      pago(dolares.id, 50, "2026-11-20"),
    ];
    expect(saldoCarteraAlDia(cuentas, pagos, "suc-001", "2026-11-30")).toBe(700);
    expect(saldoCarteraAlDia(cuentas, pagos, "suc-001", "2026-12-07")).toBe(500);
    expect(saldoCarteraAlDia(cuentas, pagos, "suc-002", "2026-12-07")).toBe(5000);
    expect(saldoCarteraAlDia(cuentas, pagos, "suc-003", "2026-12-07")).toBe(0);
  });
});

describe("efectivoNetoAlDia", () => {
  it("son los cobros menos los pagos sin cuenta bancaria hasta la fecha, de cuentas vigentes en pesos", () => {
    const cobrar = cuenta({ total: 1000 });
    const enDolares = cuenta({ total: 1000, moneda: "USD" });
    const pagar = porPagar({ total: 800 });
    const cancelada = porPagar({ total: 800, cancelada: true });
    const efectivo = { metodo: "EFECTIVO" as const, cuentaBancariaId: undefined };
    const pagos = [
      pago(cobrar.id, 600, "2026-11-15", efectivo),
      pago(cobrar.id, 100, "2026-11-16"),
      pago(cobrar.id, 50, "2026-12-02", efectivo),
      pago(enDolares.id, 70, "2026-11-15", efectivo),
      pago(pagar.id, 250, "2026-11-20", { ...efectivo, tipo: "PAGO" }),
      pago(cancelada.id, 30, "2026-11-20", { ...efectivo, tipo: "PAGO" }),
      pago(cobrar.id, 40, "2026-11-15", { ...efectivo, sucursalId: "suc-002" }),
    ];
    const neto = (fecha: string, sucursalId = "suc-001") =>
      efectivoNetoAlDia(
        [cobrar, enDolares],
        [pagar, cancelada],
        pagos,
        sucursalId,
        fecha,
      );
    expect(neto("2026-11-30")).toBe(350);
    expect(neto("2026-12-07")).toBe(400);
    expect(neto("2026-12-07", "suc-002")).toBe(40);
    expect(neto("2026-10-31")).toBe(0);
  });
});

describe("fraccionVencida", () => {
  it("es vencido entre saldo, o undefined sin saldo", () => {
    expect(fraccionVencida({ saldo: 0, vencido: 0 })).toBeUndefined();
    expect(fraccionVencida({ saldo: 200, vencido: 20 })).toBeCloseTo(0.1);
    expect(fraccionVencida({ saldo: 200, vencido: 50 })).toBeCloseTo(0.25);
  });
});
