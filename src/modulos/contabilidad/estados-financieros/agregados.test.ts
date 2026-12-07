import { describe, expect, it } from "vitest";

import { balanza } from "../dominio/balanza";
import type { CuentaContable, Poliza } from "../dominio/tipos";
import {
  estadoDeResultadosComparado,
  filasConMovimiento,
  mesesHasta,
  periodoDe,
  renglonesDeResultados,
  serieDeResultados,
  totalesDeBalanza,
} from "./agregados";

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

const INGRESO = {
  tipo: "INGRESO",
  naturaleza: "ACREEDORA",
  rubro: "RESULTADOS",
} as const;
const COSTO = { tipo: "COSTO", naturaleza: "DEUDORA", rubro: "RESULTADOS" } as const;
const GASTO = { tipo: "GASTO", naturaleza: "DEUDORA", rubro: "RESULTADOS" } as const;

const CUENTAS = [
  cuenta("1000", {}),
  cuenta("bancos", { padreId: "1000" }),
  cuenta("4000", INGRESO),
  cuenta("ventas", { ...INGRESO, padreId: "4000" }),
  cuenta("intereses-ganados", {
    ...INGRESO,
    padreId: "4000",
    marca: "PRODUCTOS_FINANCIEROS",
  }),
  cuenta("5000", COSTO),
  cuenta("materiales", { ...COSTO, padreId: "5000" }),
  cuenta("6000", GASTO),
  cuenta("generales", { ...GASTO, padreId: "6000" }),
  cuenta("intereses", { ...GASTO, padreId: "6000", marca: "GASTOS_FINANCIEROS" }),
];

function poliza(
  id: string,
  fecha: string,
  movimientos: [string, number, number][],
): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    folio: id,
    tipo: "DIARIO",
    fecha,
    concepto: id,
    estado: "APLICADA",
    origen: "MANUAL",
    movimientos: movimientos.map(([cuentaId, cargo, abono]) => ({
      cuentaId,
      cargo,
      abono,
    })),
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

/** Un mes con ventas, productos financieros, costos, gastos y gastos financieros. */
function mesCompleto(id: string, fecha: string, venta: number): Poliza {
  return poliza(id, fecha, [
    ["bancos", venta + 50, 0],
    ["ventas", 0, venta],
    ["intereses-ganados", 0, 50],
    ["materiales", 400, 0],
    ["generales", 200, 0],
    ["intereses", 30, 0],
    ["bancos", 0, 630],
  ]);
}

const POLIZAS = [
  mesCompleto("p-2025-11", "2025-11-10", 800),
  mesCompleto("p-2026-10", "2026-10-10", 900),
  mesCompleto("p-2026-11", "2026-11-10", 1_000),
];

describe("renglonesDeResultados", () => {
  it("separa los financieros de la operación", () => {
    expect(
      renglonesDeResultados({
        ingresos: 1_050,
        costos: 400,
        gastos: 230,
        utilidad: 420,
        productosFinancieros: 50,
        gastosFinancieros: 30,
      }),
    ).toEqual({
      ingresosDeOperacion: 1_000,
      costos: 400,
      utilidadBruta: 600,
      gastosDeOperacion: 200,
      utilidadDeOperacion: 400,
      productosFinancieros: 50,
      gastosFinancieros: 30,
      utilidad: 420,
    });
  });
});

describe("estadoDeResultadosComparado", () => {
  it("da el mes, el acumulado y la variación contra el mismo mes del año anterior", () => {
    const { filas, conComparativo } = estadoDeResultadosComparado(
      POLIZAS,
      CUENTAS,
      "2026-11",
    );
    expect(conComparativo).toBe(true);
    const ingresos = filas.find((fila) => fila.clave === "ingresosDeOperacion");
    expect(ingresos).toMatchObject({
      delMes: 1_000,
      acumulado: 1_900,
      variacion: { absoluta: 200, porcentual: 0.25 },
    });
    expect(filas.find((fila) => fila.clave === "utilidad")?.delMes).toBe(420);
  });

  it("sin pólizas en el mismo mes del año anterior no hay comparativo", () => {
    const { filas, conComparativo } = estadoDeResultadosComparado(
      POLIZAS,
      CUENTAS,
      "2026-10",
    );
    expect(conComparativo).toBe(false);
    expect(filas.every((fila) => fila.variacion === null)).toBe(true);
  });
});

describe("balanza, periodos y serie", () => {
  it("los totales de la balanza cuadran y no cuentan dos veces a las agrupadoras", () => {
    const filas = balanza(POLIZAS, CUENTAS, "2026-11-01", "2026-11-30");
    expect(totalesDeBalanza(filas)).toEqual({
      cargos: 1_680,
      abonos: 1_680,
      cuadra: true,
    });
    const conSinUso = balanza(
      POLIZAS,
      [...CUENTAS, cuenta("sin-uso", { padreId: "1000" })],
      "2026-11-01",
      "2026-11-30",
    );
    const conMovimiento = filasConMovimiento(conSinUso);
    expect(conMovimiento.map((fila) => fila.cuenta.id)).not.toContain("sin-uso");
    expect(conMovimiento).toHaveLength(conSinUso.length - 1);
  });

  it("arma el periodo del mes y el acumulado del año", () => {
    expect(periodoDe("2026-11", "MES")).toEqual({
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
    expect(periodoDe("2026-11", "ACUMULADO")).toEqual({
      desde: "2026-01-01",
      hasta: "2026-11-30",
    });
    expect(mesesHasta("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("la serie cubre 12 meses terminando en el mes elegido", () => {
    const serie = serieDeResultados(POLIZAS, CUENTAS, "2026-11");
    expect(serie).toHaveLength(12);
    expect(serie[11]).toEqual({
      mes: "nov 2026",
      ingresos: 1_050,
      egresos: 630,
      utilidad: 420,
    });
    expect(serie[0].mes).toBe("dic 2025");
  });
});
