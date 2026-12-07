import { describe, expect, it } from "vitest";

import {
  balanceGeneral,
  estadoDeResultados,
  estadoDeResultadosPorMes,
  saldosParaIndicadores,
} from "./estados";
import type { CuentaContable, MovimientoPoliza, Poliza } from "./tipos";

const MOMENTO = "2026-01-01T10:00:00-06:00";

function cuenta(id: string, datos: Partial<CuentaContable>): CuentaContable {
  return {
    id,
    codigo: id,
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

const ACTIVO_C = {
  tipo: "ACTIVO",
  naturaleza: "DEUDORA",
  rubro: "ACTIVO_CIRCULANTE",
} as const;
const ACTIVO_NC = {
  tipo: "ACTIVO",
  naturaleza: "DEUDORA",
  rubro: "ACTIVO_NO_CIRCULANTE",
} as const;
const PASIVO = {
  tipo: "PASIVO",
  naturaleza: "ACREEDORA",
  rubro: "PASIVO_CORTO_PLAZO",
} as const;
const CAPITAL = { tipo: "CAPITAL", naturaleza: "ACREEDORA", rubro: "CAPITAL" } as const;
const INGRESO = {
  tipo: "INGRESO",
  naturaleza: "ACREEDORA",
  rubro: "RESULTADOS",
} as const;
const GASTO = { tipo: "GASTO", naturaleza: "DEUDORA", rubro: "RESULTADOS" } as const;

const CUENTAS: CuentaContable[] = [
  cuenta("1000", ACTIVO_C),
  cuenta("bancos", { ...ACTIVO_C, padreId: "1000", marca: "BANCOS" }),
  cuenta("clientes", { ...ACTIVO_C, padreId: "1000", marca: "CLIENTES" }),
  cuenta("1500", ACTIVO_NC),
  cuenta("equipo", { ...ACTIVO_NC, padreId: "1500" }),
  cuenta("depreciacion", { ...ACTIVO_NC, naturaleza: "ACREEDORA", padreId: "1500" }),
  cuenta("2000", PASIVO),
  cuenta("iva", { ...PASIVO, padreId: "2000" }),
  cuenta("3000", CAPITAL),
  cuenta("social", { ...CAPITAL, padreId: "3000" }),
  cuenta("4000", INGRESO),
  cuenta("ventas", { ...INGRESO, padreId: "4000" }),
  // La marca de la agrupadora la heredan sus subcuentas.
  cuenta("4200", { ...INGRESO, marca: "PRODUCTOS_FINANCIEROS" }),
  cuenta("intereses-ganados", { ...INGRESO, padreId: "4200" }),
  cuenta("6000", GASTO),
  cuenta("generales", { ...GASTO, padreId: "6000" }),
  cuenta("intereses", { ...GASTO, padreId: "6000", marca: "GASTOS_FINANCIEROS" }),
];

function poliza(
  id: string,
  fecha: string,
  movimientos: [string, number, number][],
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
    movimientos: movimientos.map(([cuentaId, cargo, abono]): MovimientoPoliza => ({
      cuentaId,
      cargo,
      abono,
    })),
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

/** Tres pólizas cuadradas del año en curso. */
const TRES_POLIZAS: Poliza[] = [
  poliza("apertura", "2026-01-02", [
    ["bancos", 10_000, 0],
    ["equipo", 5_000, 0],
    ["depreciacion", 0, 1_000],
    ["social", 0, 14_000],
  ]),
  poliza("venta", "2026-03-15", [
    ["clientes", 11_600, 0],
    ["ventas", 0, 10_000],
    ["iva", 0, 1_600],
  ]),
  poliza("gastos", "2026-03-20", [
    ["generales", 3_000, 0],
    ["intereses", 200, 0],
    ["bancos", 0, 3_200],
    ["bancos", 100, 0],
    ["intereses-ganados", 0, 0.5],
    ["bancos", 0.5, 0],
    ["bancos", 0, 100],
  ]),
];

const FIN_DE_ANIO = "2026-12-31";

describe("estadoDeResultados", () => {
  it("separa productos y gastos financieros dentro de ingresos y gastos", () => {
    expect(estadoDeResultados(TRES_POLIZAS, CUENTAS, "2026-01-01", FIN_DE_ANIO)).toEqual({
      ingresos: 10_000.5,
      costos: 0,
      gastos: 3_200,
      utilidad: 6_800.5,
      productosFinancieros: 0.5,
      gastosFinancieros: 200,
    });
  });

  it("arma un estado por mes", () => {
    const meses = estadoDeResultadosPorMes(TRES_POLIZAS, CUENTAS, ["2026-02", "2026-03"]);
    expect(meses.map((mes) => [mes.mes, mes.utilidad])).toEqual([
      ["2026-02", 0],
      ["2026-03", 6_800.5],
    ]);
  });
});

describe("balanceGeneral", () => {
  it("con tres pólizas cuadradas cumple activo = pasivo + capital + resultados", () => {
    const balance = balanceGeneral(TRES_POLIZAS, CUENTAS, FIN_DE_ANIO);
    expect(balance.activo.total).toBe(10_000 + 5_000 - 1_000 + 11_600 - 3_200 + 0.5);
    expect(balance.pasivo.total).toBe(1_600);
    expect(balance.capital.total).toBe(14_000);
    expect(balance.diferencia).toBe(0);
    expect(balance.cuadra).toBe(true);
    // La depreciación acumulada resta dentro del activo no circulante.
    const noCirculante = balance.activo.rubros.find(
      (rubro) => rubro.rubro === "ACTIVO_NO_CIRCULANTE",
    );
    expect(noCirculante?.total).toBe(4_000);
  });

  it("una póliza en borrador o cancelada no cambia ningún saldo", () => {
    const base = balanceGeneral(TRES_POLIZAS, CUENTAS, FIN_DE_ANIO);
    for (const estado of ["BORRADOR", "CANCELADA"] as const) {
      const extra = poliza(
        `extra-${estado}`,
        "2026-04-01",
        [
          ["bancos", 50_000, 0],
          ["ventas", 0, 30_000],
        ],
        estado,
      );
      expect(balanceGeneral([...TRES_POLIZAS, extra], CUENTAS, FIN_DE_ANIO)).toEqual(
        base,
      );
      expect(
        estadoDeResultados([...TRES_POLIZAS, extra], CUENTAS, "2026-01-01", FIN_DE_ANIO),
      ).toEqual(estadoDeResultados(TRES_POLIZAS, CUENTAS, "2026-01-01", FIN_DE_ANIO));
    }
  });

  it("la utilidad del año es igual al resultado del ejercicio del balance", () => {
    const balance = balanceGeneral(TRES_POLIZAS, CUENTAS, FIN_DE_ANIO);
    const resultados = estadoDeResultados(
      TRES_POLIZAS,
      CUENTAS,
      "2026-01-01",
      FIN_DE_ANIO,
    );
    expect(balance.resultadoDelEjercicio).toBe(resultados.utilidad);
    expect(balance.resultadoEjerciciosAnteriores).toBe(0);
  });

  it("con ingresos del año anterior cuadra y el resultado del ejercicio no los incluye", () => {
    const anterior = poliza("anio-anterior", "2025-11-30", [
      ["bancos", 2_500, 0],
      ["ventas", 0, 2_500],
    ]);
    const polizas = [...TRES_POLIZAS, anterior];
    const balance = balanceGeneral(polizas, CUENTAS, FIN_DE_ANIO);
    expect(balance.cuadra).toBe(true);
    expect(balance.resultadoEjerciciosAnteriores).toBe(2_500);
    expect(balance.resultadoDelEjercicio).toBe(
      estadoDeResultados(polizas, CUENTAS, "2026-01-01", FIN_DE_ANIO).utilidad,
    );
    expect(balance.resultadoDelEjercicio).toBe(6_800.5);
  });

  it("un descuadre se detecta", () => {
    const descuadrada = poliza("mala", "2026-05-01", [["bancos", 10, 0]]);
    const balance = balanceGeneral([...TRES_POLIZAS, descuadrada], CUENTAS, FIN_DE_ANIO);
    expect(balance.cuadra).toBe(false);
    expect(balance.diferencia).toBe(10);
  });
});

describe("saldosParaIndicadores", () => {
  it("da los totales por rubro y los saldos de las cuentas marcadas", () => {
    expect(saldosParaIndicadores(TRES_POLIZAS, CUENTAS, FIN_DE_ANIO)).toEqual({
      activoCirculante: 18_400.5,
      activoNoCirculante: 4_000,
      pasivoCortoPlazo: 1_600,
      pasivoLargoPlazo: 0,
      capital: 20_800.5,
      bancos: 6_800.5,
      clientes: 11_600,
      inventario: 0,
      anticiposProveedores: 0,
      pagosAnticipados: 0,
    });
  });
});
