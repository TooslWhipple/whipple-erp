import { describe, expect, it } from "vitest";

import {
  antiguedadDelSaldo,
  errorDeMovimientoDeCascos,
  saldoPorDevolver,
  saldosDeCascos,
  totalesDeCascos,
} from "./cascos";
import { unMovimientoDeCascos } from "./fixtures";

describe("saldo por devolver", () => {
  const movimientos = [
    unMovimientoDeCascos({ id: "1", cantidad: 10 }),
    unMovimientoDeCascos({
      id: "2",
      cantidad: 4,
      sentido: "ENTRADA",
      fecha: "2026-12-05",
    }),
    unMovimientoDeCascos({ id: "3", cantidad: 3, tipo: "TIPO_24" }),
    unMovimientoDeCascos({ id: "4", cantidad: 2, sucursalId: "suc-002" }),
  ];

  it("con 10 salidas y 4 entradas del Tipo 42 el saldo es 6 y una entrada de 7 se rechaza", () => {
    expect(saldoPorDevolver(movimientos, "suc-001", "cli-1", "TIPO_42")).toBe(6);
    const entrada = {
      sucursalId: "suc-001",
      clienteId: "cli-1",
      tipo: "TIPO_42",
      sentido: "ENTRADA",
    } as const;
    expect(errorDeMovimientoDeCascos(movimientos, { ...entrada, cantidad: 7 })).toMatch(
      /solo debe 6/,
    );
    expect(
      errorDeMovimientoDeCascos(movimientos, { ...entrada, cantidad: 6 }),
    ).toBeNull();
    expect(
      errorDeMovimientoDeCascos(movimientos, {
        ...entrada,
        cantidad: 1,
        clienteId: "cli-9",
      }),
    ).toMatch(/no debe/);
    expect(
      errorDeMovimientoDeCascos(movimientos, {
        ...entrada,
        sentido: "SALIDA",
        cantidad: 1.5,
      }),
    ).toMatch(/entero/);
  });

  it("los saldos van por sucursal, cliente y tipo y las tarjetas los suman", () => {
    const saldos = saldosDeCascos(movimientos, "2026-12-15");
    expect(saldos.map((s) => `${s.sucursalId}|${s.tipo}|${s.saldo}`).sort()).toEqual([
      "suc-001|TIPO_24|3",
      "suc-001|TIPO_42|6",
      "suc-002|TIPO_42|2",
    ]);
    expect(totalesDeCascos(saldos)).toEqual({
      porDevolver: 11,
      clientesConSaldo: 1,
      masAntiguo: 14,
    });
  });
});

describe("antigüedad del saldo", () => {
  it("lo más viejo se devuelve primero: a día 40 el saldo restante tiene 20 días", () => {
    const movimientos = [
      unMovimientoDeCascos({ id: "1", cantidad: 5, fecha: "2026-01-01" }),
      unMovimientoDeCascos({ id: "2", cantidad: 5, fecha: "2026-01-20" }),
      unMovimientoDeCascos({
        id: "3",
        cantidad: 5,
        fecha: "2026-01-25",
        sentido: "ENTRADA",
      }),
    ];
    expect(
      antiguedadDelSaldo(movimientos, "suc-001", "cli-1", "TIPO_42", "2026-02-09"),
    ).toBe(20);
  });

  it("sin saldo no hay antigüedad", () => {
    const movimientos = [
      unMovimientoDeCascos({ id: "1", cantidad: 2 }),
      unMovimientoDeCascos({ id: "2", cantidad: 2, sentido: "ENTRADA" }),
    ];
    expect(
      antiguedadDelSaldo(movimientos, "suc-001", "cli-1", "TIPO_42", "2026-12-15"),
    ).toBe(null);
    expect(saldosDeCascos(movimientos, "2026-12-15")).toEqual([]);
  });
});
