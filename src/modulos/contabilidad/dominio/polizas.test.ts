import { describe, expect, it } from "vitest";

import {
  erroresDeMovimientos,
  erroresDePoliza,
  estaCuadrada,
  totalesDePoliza,
} from "./polizas";
import type { CuentaContable, MovimientoPoliza } from "./tipos";

const MOMENTO = "2026-01-01T10:00:00-06:00";

function cuenta(id: string, datos: Partial<CuentaContable> = {}): CuentaContable {
  return {
    id,
    codigo: id,
    nombre: id,
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    padreId: "1100",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...datos,
  };
}

const CUENTAS = [
  cuenta("1100", { padreId: undefined }),
  cuenta("1101"),
  cuenta("1102"),
  cuenta("1103", { activa: false }),
];

const mov = (cuentaId: string, cargo: number, abono: number): MovimientoPoliza => ({
  cuentaId,
  cargo,
  abono,
});

describe("totales y cuadre", () => {
  it("suma cargos y abonos y calcula la diferencia", () => {
    const poliza = { movimientos: [mov("1101", 100.1, 0), mov("1102", 0, 100.05)] };
    expect(totalesDePoliza(poliza)).toEqual({
      cargos: 100.1,
      abonos: 100.05,
      diferencia: 0.05,
    });
    expect(estaCuadrada(poliza)).toBe(false);
  });

  it("cuadra con importes de flotante que suman lo mismo", () => {
    const poliza = {
      movimientos: [mov("1101", 0.1, 0), mov("1101", 0.2, 0), mov("1102", 0, 0.3)],
    };
    expect(estaCuadrada(poliza)).toBe(true);
  });
});

describe("erroresDeMovimientos y erroresDePoliza", () => {
  it("un borrador sin cuadrar pasa los movimientos pero no la póliza", () => {
    const borrador = { movimientos: [mov("1101", 500, 0), mov("1102", 0, 300)] };
    expect(erroresDeMovimientos(borrador, CUENTAS)).toEqual([]);
    expect(erroresDePoliza(borrador, CUENTAS)).toEqual([
      "Los cargos y los abonos no suman lo mismo.",
    ]);
  });

  it("exige al menos un movimiento, y dos para aplicar", () => {
    expect(erroresDeMovimientos({ movimientos: [] }, CUENTAS)).toEqual([
      "Agrega al menos un movimiento.",
    ]);
    const uno = { movimientos: [mov("1101", 10, 0)] };
    expect(erroresDeMovimientos(uno, CUENTAS)).toEqual([]);
    expect(erroresDePoliza(uno, CUENTAS)).toContain(
      "Una póliza aplicada lleva al menos dos movimientos.",
    );
  });

  it("rechaza cargo y abono a la vez, ninguno, o importes negativos", () => {
    const errores = erroresDeMovimientos(
      { movimientos: [mov("1101", 5, 5), mov("1102", 0, 0), mov("1101", -1, 0)] },
      CUENTAS,
    );
    expect(errores).toEqual([
      "Renglón 1: lleva cargo o abono, no los dos.",
      "Renglón 2: escribe el cargo o el abono.",
      "Renglón 3: los importes no pueden ser negativos.",
    ]);
  });

  it("rechaza cuentas inexistentes, inactivas o agrupadoras", () => {
    const errores = erroresDeMovimientos(
      { movimientos: [mov("9999", 1, 0), mov("1103", 1, 0), mov("1100", 0, 2)] },
      CUENTAS,
    );
    expect(errores).toEqual([
      "Renglón 1: elige una cuenta del catálogo.",
      "Renglón 2: la cuenta 1103 está inactiva.",
      "Renglón 3: la cuenta 1100 es agrupadora; usa una de sus subcuentas.",
    ]);
  });
});
