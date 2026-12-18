import { describe, expect, it } from "vitest";

import { SIN_RECOMENDACIONES } from "../dominio/indicadores";
import type { CuentaContable, Poliza } from "../dominio/tipos";
import { mesConCifras, renglonCarteraVencida, reporteEjecutivo } from "./agregados";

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

const AC = { tipo: "ACTIVO", naturaleza: "DEUDORA", rubro: "ACTIVO_CIRCULANTE" } as const;
const PCP = {
  tipo: "PASIVO",
  naturaleza: "ACREEDORA",
  rubro: "PASIVO_CORTO_PLAZO",
} as const;
const CAP = { tipo: "CAPITAL", naturaleza: "ACREEDORA", rubro: "CAPITAL" } as const;
const ING = { tipo: "INGRESO", naturaleza: "ACREEDORA", rubro: "RESULTADOS" } as const;
const GAS = { tipo: "GASTO", naturaleza: "DEUDORA", rubro: "RESULTADOS" } as const;

const CUENTAS = [
  cuenta("1000", AC),
  cuenta("bancos", { ...AC, padreId: "1000", marca: "BANCOS" }),
  cuenta("clientes", { ...AC, padreId: "1000", marca: "CLIENTES" }),
  cuenta("2000", PCP),
  cuenta("proveedores", { ...PCP, padreId: "2000" }),
  cuenta("3000", CAP),
  cuenta("social", { ...CAP, padreId: "3000" }),
  cuenta("4000", ING),
  cuenta("ventas", { ...ING, padreId: "4000" }),
  cuenta("6000", GAS),
  cuenta("gastos", { ...GAS, padreId: "6000" }),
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
    origen: "SEMILLA",
    movimientos: movimientos.map(([cuentaId, cargo, abono]) => ({
      cuentaId,
      cargo,
      abono,
    })),
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

/**
 * Datos sanos: razón circulante cerca de 2, margen neto y operativo de 10%,
 * endeudamiento menor a 60%, días de cobro bajos y ROE de un 12%: ningún
 * umbral de recomendación se cumple.
 */
const SANOS: Poliza[] = [
  poliza("apertura", "2026-10-01", [
    ["bancos", 1_400, 0],
    ["clientes", 100, 0],
    ["proveedores", 0, 750],
    ["social", 0, 750],
  ]),
  poliza("ventas", "2026-11-05", [
    ["bancos", 1_000, 0],
    ["ventas", 0, 1_000],
  ]),
  poliza("gastos", "2026-11-20", [
    ["gastos", 900, 0],
    ["bancos", 0, 900],
  ]),
];

describe("reporteEjecutivo", () => {
  it("arma seis meses de liquidez terminando en el mes elegido", () => {
    const reporte = reporteEjecutivo(SANOS, CUENTAS, "2026-11");
    expect(reporte.liquidez.map((fila) => fila.mes)).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(reporte.liquidez[5]).toMatchObject({
      activoCirculante: 1_600,
      pasivoCortoPlazo: 750,
      capitalDeTrabajo: 850,
    });
    expect(reporte.historial.map((fila) => fila.mes)).toHaveLength(6);
    expect(reporte.historial[5]).toMatchObject({
      ingresos: 1_000,
      utilidad: 100,
      margenNeto: 0.1,
    });
  });

  it("usa el último mes con datos cuando el elegido no tiene pólizas", () => {
    const reporte = reporteEjecutivo(SANOS, CUENTAS, "2026-12");
    expect(reporte.mes).toBe("2026-11");
    expect(reporte.usaOtroMes).toBe(true);
    expect(reporte.resultados.utilidadDelMes).toBe(100);
    expect(mesConCifras([], "2026-12")).toBeNull();
    expect(reporteEjecutivo([], CUENTAS, "2026-12").sinDatos).toBe(true);
  });

  it("calcula márgenes con el mes y rotaciones con los 12 meses", () => {
    const conAnterior = [
      ...SANOS,
      poliza("venta-anterior", "2026-03-10", [
        ["clientes", 2_000, 0],
        ["ventas", 0, 2_000],
      ]),
    ];
    const reporte = reporteEjecutivo(conAnterior, CUENTAS, "2026-11");
    expect(reporte.indicadores.margenNeto).toBeCloseTo(0.1);
    expect(reporte.indicadores.margenOperativo).toBeCloseTo(0.1);
    // Ingresos de 12 meses = 3,000; clientes = 2,100.
    expect(reporte.indicadores.rotacionCuentasPorCobrar).toBeCloseTo(3_000 / 2_100);
    expect(reporte.resultados.ingresosAcumulados).toBe(3_000);
    expect(reporte.resultados.utilidadAcumulada).toBe(2_100);
  });

  it("sin saldo de clientes, el cartel de días de cobro dice «Sin datos» y no recomienda cobranza", () => {
    const cobrado = [
      ...SANOS,
      poliza("cobro-total", "2026-11-10", [
        ["bancos", 100, 0],
        ["clientes", 0, 100],
      ]),
    ];
    const reporte = reporteEjecutivo(cobrado, CUENTAS, "2026-11");
    expect(reporte.indicadores.diasCuentasPorCobrar).toBe(0);
    const renglon = reporte.resumen.find((fila) => fila.clave === "diasCuentasPorCobrar");
    expect(renglon).toMatchObject({ tono: "neutro", estado: "Sin datos", valor: "—" });
    expect(reporte.recomendaciones).toEqual([
      { nivel: "POSITIVO", texto: SIN_RECOMENDACIONES },
    ]);
  });

  it("con saldo de clientes negativo tampoco mide días ni recomienda cobranza", () => {
    const sobrecobrado = [
      ...SANOS,
      poliza("cobro-de-mas", "2026-11-10", [
        ["bancos", 150, 0],
        ["clientes", 0, 150],
      ]),
    ];
    const reporte = reporteEjecutivo(sobrecobrado, CUENTAS, "2026-11");
    const renglon = reporte.resumen.find((fila) => fila.clave === "diasCuentasPorCobrar");
    expect(renglon).toMatchObject({ tono: "neutro", estado: "Sin datos" });
    expect(reporte.recomendaciones).toEqual([
      { nivel: "POSITIVO", texto: SIN_RECOMENDACIONES },
    ]);
  });

  it("entrega «Sin recomendaciones específicas» cuando ningún umbral se cumple", () => {
    const reporte = reporteEjecutivo(SANOS, CUENTAS, "2026-11");
    expect(reporte.recomendaciones).toEqual([
      { nivel: "POSITIVO", texto: SIN_RECOMENDACIONES },
    ]);
    expect(reporte.resumen.map((renglon) => renglon.tono)).toEqual([
      "verde",
      "verde",
      "azul",
      "verde",
      "verde",
    ]);
  });
});

describe("renglonCarteraVencida", () => {
  it("es sano hasta el 20 % y de alerta arriba", () => {
    expect(renglonCarteraVencida({ saldo: 100, vencido: 20 })).toMatchObject({
      clave: "carteraVencida",
      tono: "verde",
      estado: "Sana",
      valor: "20.0%",
    });
    expect(renglonCarteraVencida({ saldo: 100, vencido: 21 })).toMatchObject({
      tono: "ambar",
      estado: "Alta",
    });
  });

  it("sin saldo dice «Sin datos»", () => {
    expect(renglonCarteraVencida({ saldo: 0, vencido: 0 })).toMatchObject({
      tono: "neutro",
      estado: "Sin datos",
      valor: "—",
    });
  });
});
