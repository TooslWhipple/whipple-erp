import { describe, expect, it } from "vitest";

import {
  kpisCartera,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  type CuentaPorCobrar,
  type CuentaPorPagar,
  type Pago,
} from "@/modulos/finanzas";
import { existencias, semillaMovimientos } from "@/modulos/inventario";
import type { FacturaVenta, VentaHistorica } from "@/modulos/ventas";
import { sumar } from "@/nucleo/dinero";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import {
  periodoDeOpcion,
  reporteAntiguedadCobrar,
  reporteExistenciasValorizadas,
  reporteFlujoMensual,
  reportePagarPorProveedor,
  reporteVentasPorVendedor,
} from "./calculos";
import { REPORTES, reportesVisibles } from "./definiciones";
import type { DatosReporte, FilaReporte } from "./tipos";

const MOMENTO = "2026-01-01T09:00:00-06:00";
const HOY = "2026-12-07";
const SIN_PERIODO = { desde: HOY, hasta: HOY };

function datos(parcial: Partial<DatosReporte>): DatosReporte {
  return {
    cobrar: [],
    pagar: [],
    pagos: [],
    proyectos: [],
    categorias: [],
    contratos: [],
    cortes: [],
    estimaciones: [],
    facturas: [],
    historicas: [],
    pedidos: [],
    ordenes: [],
    movimientos: [],
    productos: [],
    almacenes: [],
    plazas: [],
    locales: [],
    contratosDeRenta: [],
    clientes: [],
    proveedores: [],
    usuarios: [],
    hoy: HOY,
    ...parcial,
  };
}

function sumaDe(filas: readonly FilaReporte[], clave: string): number {
  return sumar(filas.map((fila) => Number(fila[clave])));
}

function pago(id: string, parcial: Partial<Pago>): Pago {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    tipo: "COBRO",
    cuentaId: "cxc-1",
    monto: 100,
    fecha: HOY,
    metodo: "TRANSFERENCIA",
    registradoPor: "usr-003",
    ...parcial,
  };
}

function factura(
  id: string,
  fecha: string,
  total: number,
  vendedorId: string,
): FacturaVenta {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: `A-2026-${id}`,
    fecha,
    vendedorId,
    partidas: [],
    tasaIva: 0.16,
    subtotal: total,
    descuento: 0,
    iva: 0,
    total,
    serie: "A",
    clienteId: "cli-1",
    moneda: "MXN",
    uuid: `uuid-${id}`,
    estado: "VIGENTE",
  };
}

function historica(mes: string, facturado: number, vendedorId: string): VentaHistorica {
  return {
    id: `hist-${mes}-${vendedorId}`,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    mes,
    vendedorId,
    clienteId: "cli-1",
    facturado,
    facturas: 2,
    pedidos: facturado,
  };
}

describe("antigüedad de cuentas por cobrar", () => {
  it("suma lo mismo que el saldo de kpisCartera", () => {
    const semilla = semillaCuentasPorCobrar(HOY);
    const cobrar: CuentaPorCobrar[] = [
      ...semilla,
      { ...semilla[0], id: "cxc-cancelada", cancelada: true },
      { ...semilla[0], id: "cxc-usd", moneda: "USD" },
    ];
    const reporte = reporteAntiguedadCobrar(datos({ cobrar }));
    expect(reporte.tabla.filas).toHaveLength(5);
    expect(sumaDe(reporte.tabla.filas, "monto")).toBe(kpisCartera(cobrar, HOY).saldo);
    expect(reporte.indicadores[0].valor).toBe(kpisCartera(cobrar, HOY).saldo);
  });

  it("sin saldos no trae renglones ni barras", () => {
    const reporte = reporteAntiguedadCobrar(datos({}));
    expect(reporte.tabla.filas).toEqual([]);
    expect(reporte.grafica.datos).toEqual([]);
  });
});

describe("cuentas por pagar por proveedor", () => {
  it("suma lo mismo que el saldo de kpisCartera de cuentas por pagar", () => {
    const semilla = semillaCuentasPorPagar(HOY);
    const pagar: CuentaPorPagar[] = [
      ...semilla,
      { ...semilla[0], id: "cxp-cancelada", cancelada: true },
      { ...semilla[0], id: "cxp-usd", moneda: "USD" },
    ];
    const reporte = reportePagarPorProveedor(datos({ pagar }));
    const kpis = kpisCartera(pagar, HOY);
    expect(reporte.tabla.filas.length).toBeGreaterThan(0);
    expect(sumaDe(reporte.tabla.filas, "saldo")).toBe(kpis.saldo);
    expect(sumaDe(reporte.tabla.filas, "vencido")).toBe(kpis.vencido);
  });
});

describe("flujo de efectivo por mes", () => {
  it("ubica cada pago en su mes y deja fuera lo que no es MXN o queda fuera del periodo", () => {
    const cobrar = [
      { ...semillaCuentasPorCobrar(HOY)[0], id: "cxc-1", moneda: "MXN" as const },
      { ...semillaCuentasPorCobrar(HOY)[0], id: "cxc-usd", moneda: "USD" as const },
    ];
    const pagar = [
      { ...semillaCuentasPorPagar(HOY)[0], id: "cxp-1", moneda: "MXN" as const },
    ];
    const pagos = [
      pago("p-1", { cuentaId: "cxc-1", monto: 1000, fecha: "2026-10-31" }),
      pago("p-2", { cuentaId: "cxc-1", monto: 500, fecha: "2026-11-01" }),
      pago("p-3", { tipo: "PAGO", cuentaId: "cxp-1", monto: 300, fecha: "2026-11-15" }),
      pago("p-4", { cuentaId: "cxc-usd", monto: 999, fecha: "2026-11-20" }),
      pago("p-5", { cuentaId: "cxc-1", monto: 50, fecha: "2026-12-01" }),
      pago("p-6", { cuentaId: "cxc-1", monto: 70, fecha: "2026-09-30" }),
    ];
    const reporte = reporteFlujoMensual(datos({ cobrar, pagar, pagos }), {
      desde: "2026-10-01",
      hasta: "2026-12-31",
    });
    expect(reporte.tabla.filas).toEqual([
      { mes: "oct 2026", cobrado: 1000, pagado: 0, neto: 1000 },
      { mes: "nov 2026", cobrado: 500, pagado: 300, neto: 200 },
      { mes: "dic 2026", cobrado: 50, pagado: 0, neto: 50 },
    ]);
    expect(reporte.indicadores.map((i) => i.valor)).toEqual([1550, 300, 1250]);
  });
});

describe("ventas por vendedor", () => {
  it("con periodo de un año incluye el historial agregado sin duplicar meses", () => {
    // El historial llega a octubre: el corte es noviembre y la factura de octubre no se suma.
    const historicas = [
      historica("2025-12", 9_000, "usr-010"),
      historica("2026-09", 10_000, "usr-010"),
      historica("2026-10", 20_000, "usr-010"),
      historica("2026-10", 5_000, "usr-011"),
    ];
    const facturas = [
      factura("f-oct", "2026-10-15", 7_777, "usr-010"),
      factura("f-nov", "2026-11-10", 3_000, "usr-010"),
      factura("f-dic", "2026-12-02", 1_500, "usr-011"),
    ];
    const anio = periodoDeOpcion("anio", HOY, SIN_PERIODO);
    expect(anio).toEqual({ desde: "2026-01-01", hasta: "2026-12-31" });
    const reporte = reporteVentasPorVendedor(datos({ facturas, historicas }), anio);
    expect(reporte.tabla.filas.map((f) => [f.vendedor, f.total])).toEqual([
      ["usr-010", 33_000],
      ["usr-011", 6_500],
    ]);
    expect(reporte.indicadores[0].valor).toBe(39_500);
  });
});

describe("existencias valorizadas", () => {
  it("suma el valor de existencias", () => {
    const movimientos = semillaMovimientos(HOY);
    const reporte = reporteExistenciasValorizadas(datos({ movimientos }));
    const esperado = sumar(existencias(movimientos).map((e) => e.valor));
    expect(reporte.tabla.filas.length).toBeGreaterThan(0);
    expect(sumaDe(reporte.tabla.filas, "valor")).toBe(esperado);
    expect(reporte.indicadores[0].valor).toBe(esperado);
  });
});

describe("periodos", () => {
  it("el trimestre es el trimestre en curso completo y el mes anterior es el mes completo", () => {
    expect(periodoDeOpcion("trimestre", HOY, SIN_PERIODO)).toEqual({
      desde: "2026-10-01",
      hasta: "2026-12-31",
    });
    expect(periodoDeOpcion("anterior", HOY, SIN_PERIODO)).toEqual({
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
    expect(periodoDeOpcion("trimestre", "2026-05-20", SIN_PERIODO)).toEqual({
      desde: "2026-04-01",
      hasta: "2026-06-30",
    });
  });
});

describe("reportesVisibles", () => {
  const TODOS: readonly IdModulo[] = [
    "tablero",
    "proyectos",
    "obra",
    "finanzas",
    "ventas",
    "compras",
    "inventario",
    "contabilidad",
    "catalogos",
    "administracion",
  ];
  const todosLosPermisos = { permisos: REPORTES.map((reporte) => reporte.permiso) };

  it("con todo encendido y todos los permisos lista los diez reportes", () => {
    expect(reportesVisibles(TODOS, todosLosPermisos)).toHaveLength(10);
  });

  it("oculta un reporte con un módulo apagado", () => {
    const sinProyectos = TODOS.filter((id) => id !== "proyectos" && id !== "obra");
    const ids = reportesVisibles(sinProyectos, todosLosPermisos).map((r) => r.id);
    expect(ids).not.toContain("resultado-por-proyecto");
    expect(ids).not.toContain("avance-proyectos");
    expect(ids).toContain("antiguedad-cobrar");
  });

  it("los tres de ventas exigen ventas-y-crm; con todo prendido siguen saliendo los diez", () => {
    const DE_VENTAS = [
      "ventas-por-vendedor",
      "ventas-por-cliente",
      "pedidos-sin-facturar",
    ];
    const soloAvisos = reportesVisibles(TODOS, todosLosPermisos, [
      "avisos-por-whatsapp",
    ]).map((r) => r.id);
    for (const id of DE_VENTAS) {
      expect(soloAvisos).not.toContain(id);
    }
    expect(soloAvisos).toContain("antiguedad-cobrar");
    expect(
      reportesVisibles(TODOS, todosLosPermisos, ["avisos-por-whatsapp", "ventas-y-crm"]),
    ).toHaveLength(10);
  });

  it("oculta un reporte sin su permiso", () => {
    const ids = reportesVisibles(TODOS, {
      permisos: ["finanzas.cuentas-por-cobrar.ver", "ventas.pedidos.ver"],
    }).map((r) => r.id);
    expect(ids).toEqual(["antiguedad-cobrar", "pedidos-sin-facturar"]);
  });
});
