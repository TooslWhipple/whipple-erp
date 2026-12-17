import { describe, expect, it } from "vitest";

import {
  bancosParaCuenta,
  kpisBancos,
  movimientosConSaldo,
  nombreDeBanco,
  saldoAlDia,
  saldoBancosAlDia,
  saldoDeCuenta,
  saldoMinimo,
  saldosDiarios,
} from "./bancos";
import type { CuentaBancaria, MovimientoBancario } from "./tipos";

const CUENTA: CuentaBancaria = {
  id: "cb-1",
  creadoEn: "2026-11-01T08:00:00",
  actualizadoEn: "2026-11-01T08:00:00",
  sucursalId: "suc-001",
  banco: "BBVA",
  alias: "Operación",
  terminacion: "1234",
  moneda: "MXN",
  saldoInicial: 1000,
  fechaSaldoInicial: "2026-11-30",
  activa: true,
};

let consecutivo = 0;
function movimiento(
  fecha: string,
  tipo: MovimientoBancario["tipo"],
  monto: number,
  cambios: Partial<MovimientoBancario> = {},
): MovimientoBancario {
  consecutivo += 1;
  return {
    id: `mov-${consecutivo}`,
    creadoEn: `${fecha}T10:00:00`,
    actualizadoEn: `${fecha}T10:00:00`,
    sucursalId: "suc-001",
    cuentaBancariaId: "cb-1",
    fecha,
    concepto: "Prueba",
    tipo,
    monto,
    conciliado: false,
    ...cambios,
  };
}

const MOVIMIENTOS = [
  movimiento("2026-12-01", "INGRESO", 500.1),
  movimiento("2026-12-03", "EGRESO", 200.05),
  movimiento("2026-12-03", "INGRESO", 50, { conciliado: true }),
  movimiento("2026-12-02", "INGRESO", 9999, { cuentaBancariaId: "cb-otra" }),
];

describe("saldo de una cuenta bancaria", () => {
  it("es el saldo inicial más ingresos menos egresos, solo de sus movimientos", () => {
    expect(saldoDeCuenta(CUENTA, MOVIMIENTOS)).toBe(1350.05);
    expect(saldoAlDia(CUENTA, MOVIMIENTOS, "2026-12-02")).toBe(1500.1);
  });

  it("saldosDiarios arrastra el saldo en los días sin movimientos", () => {
    expect(saldosDiarios(CUENTA, MOVIMIENTOS, "2026-11-30", "2026-12-05")).toEqual([
      { fecha: "2026-11-30", saldo: 1000 },
      { fecha: "2026-12-01", saldo: 1500.1 },
      { fecha: "2026-12-02", saldo: 1500.1 },
      { fecha: "2026-12-03", saldo: 1350.05 },
      { fecha: "2026-12-04", saldo: 1350.05 },
      { fecha: "2026-12-05", saldo: 1350.05 },
    ]);
  });

  it("el primer día del rango ya incluye lo anterior", () => {
    expect(saldosDiarios(CUENTA, MOVIMIENTOS, "2026-12-02", "2026-12-03")).toEqual([
      { fecha: "2026-12-02", saldo: 1500.1 },
      { fecha: "2026-12-03", saldo: 1350.05 },
    ]);
  });

  it("movimientosConSaldo va del más reciente al más antiguo con el saldo tras cada uno", () => {
    const filas = movimientosConSaldo(CUENTA, MOVIMIENTOS);
    expect(filas.map((f) => f.saldo)).toEqual([1350.05, 1300.05, 1500.1]);
  });

  it("saldoMinimo encuentra el peor cierre de día", () => {
    expect(
      saldoMinimo({ id: "cb-1", saldoInicial: 0 }, [
        movimiento("2026-12-01", "EGRESO", 300),
        movimiento("2026-12-02", "INGRESO", 500),
      ]),
    ).toBe(-300);
  });
});

describe("kpisBancos", () => {
  it("suma el saldo en MXN, los ingresos y egresos del mes y cuenta los no conciliados", () => {
    const dolares = { ...CUENTA, id: "cb-usd", moneda: "USD" as const };
    expect(kpisBancos([CUENTA, dolares], MOVIMIENTOS, "2026-12-07")).toEqual({
      saldoTotal: 1350.05,
      ingresosDelMes: 550.1,
      egresosDelMes: 200.05,
      sinConciliar: 2,
      fueraDeMoneda: 1,
    });
  });
});

describe("saldoBancosAlDia", () => {
  it("suma al cierre de la fecha solo las cuentas activas en pesos de la sucursal", () => {
    const cuentas: CuentaBancaria[] = [
      CUENTA,
      { ...CUENTA, id: "cb-otra", saldoInicial: 0 },
      { ...CUENTA, id: "cb-usd", moneda: "USD" },
      { ...CUENTA, id: "cb-inactiva", activa: false },
      { ...CUENTA, id: "cb-gdl", sucursalId: "suc-002", saldoInicial: 70 },
    ];
    expect(saldoBancosAlDia(cuentas, MOVIMIENTOS, "suc-001", "2026-12-02")).toBe(11499.1);
    expect(saldoBancosAlDia(cuentas, MOVIMIENTOS, "suc-001", "2026-11-30")).toBe(1000);
    expect(saldoBancosAlDia(cuentas, MOVIMIENTOS, "suc-002", "2026-12-07")).toBe(70);
    expect(saldoBancosAlDia(cuentas, MOVIMIENTOS, "suc-003", "2026-12-07")).toBe(0);
  });
});

describe("bancos para una cuenta", () => {
  it("solo ofrece los activos de la sucursal y de la moneda de la cuenta", () => {
    const bancos: CuentaBancaria[] = [
      CUENTA,
      { ...CUENTA, id: "cb-inactiva", activa: false },
      { ...CUENTA, id: "cb-gdl", sucursalId: "suc-002" },
      { ...CUENTA, id: "cb-usd", moneda: "USD" },
      { ...CUENTA, id: "cb-2", alias: "Nómina" },
    ];
    expect(
      bancosParaCuenta(bancos, { sucursalId: "suc-001", moneda: "MXN" }).map((b) => b.id),
    ).toEqual(["cb-1", "cb-2"]);
    expect(
      bancosParaCuenta(bancos, { sucursalId: "suc-001", moneda: "USD" }).map((b) => b.id),
    ).toEqual(["cb-usd"]);
  });

  it("el nombre junta banco, alias y terminación", () => {
    expect(nombreDeBanco(CUENTA)).toBe("BBVA · Operación · 1234");
  });
});
