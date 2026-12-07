import { describe, expect, it } from "vitest";

import { balanza } from "./balanza";
import type { CuentaContable, MovimientoPoliza, Poliza } from "./tipos";

const MOMENTO = "2026-01-01T10:00:00-06:00";

function cuenta(
  id: string,
  codigo: string,
  datos: Partial<CuentaContable> = {},
): CuentaContable {
  return {
    id,
    codigo,
    nombre: id,
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...datos,
  };
}

const PROVEEDORES_DATOS = {
  tipo: "PASIVO",
  naturaleza: "ACREEDORA",
  rubro: "PASIVO_CORTO_PLAZO",
} as const;

const CUENTAS = [
  cuenta("bancos", "1102", { padreId: "efectivo" }),
  cuenta("efectivo", "1100"),
  cuenta("caja", "1101", { padreId: "efectivo" }),
  cuenta("pasivo", "2100", PROVEEDORES_DATOS),
  cuenta("proveedores", "2101", { ...PROVEEDORES_DATOS, padreId: "pasivo" }),
];

function poliza(
  id: string,
  fecha: string,
  movimientos: MovimientoPoliza[],
  estado: Poliza["estado"] = "APLICADA",
): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    folio: id,
    tipo: "DIARIO",
    fecha,
    concepto: id,
    estado,
    origen: "MANUAL",
    movimientos,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const POLIZAS = [
  poliza("inicial", "2026-01-05", [
    { cuentaId: "bancos", cargo: 1000, abono: 0 },
    { cuentaId: "proveedores", cargo: 0, abono: 1000 },
  ]),
  poliza("pago", "2026-02-10", [
    { cuentaId: "proveedores", cargo: 400, abono: 0 },
    { cuentaId: "bancos", cargo: 0, abono: 400 },
  ]),
  poliza("caja", "2026-02-11", [
    { cuentaId: "caja", cargo: 50, abono: 0 },
    { cuentaId: "bancos", cargo: 0, abono: 50 },
  ]),
  poliza(
    "borrador",
    "2026-02-12",
    [
      { cuentaId: "caja", cargo: 999, abono: 0 },
      { cuentaId: "bancos", cargo: 0, abono: 999 },
    ],
    "BORRADOR",
  ),
];

describe("balanza", () => {
  const filas = balanza(POLIZAS, CUENTAS, "2026-02-01", "2026-02-28");
  const de = (id: string) => filas.find((fila) => fila.cuenta.id === id);

  it("ordena en árbol: cada agrupadora seguida de sus subcuentas por código", () => {
    expect(filas.map((fila) => [fila.cuenta.codigo, fila.nivel])).toEqual([
      ["1100", 1],
      ["1101", 2],
      ["1102", 2],
      ["2100", 1],
      ["2101", 2],
    ]);
  });

  it("calcula saldo inicial, movimientos y saldo final según la naturaleza", () => {
    expect(de("bancos")).toMatchObject({
      saldoInicial: 1000,
      cargos: 0,
      abonos: 450,
      saldoFinal: 550,
    });
    expect(de("proveedores")).toMatchObject({
      saldoInicial: 1000,
      cargos: 400,
      abonos: 0,
      saldoFinal: 600,
    });
  });

  it("acumula las subcuentas en la agrupadora e ignora los borradores", () => {
    expect(de("efectivo")).toMatchObject({
      saldoInicial: 1000,
      cargos: 50,
      abonos: 450,
      saldoFinal: 600,
    });
  });
});
