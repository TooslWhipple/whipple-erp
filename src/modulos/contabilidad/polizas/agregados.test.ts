import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar, Pago } from "@/modulos/finanzas";

import { polizasPorGenerar } from "../dominio/automaticas";
import {
  AVISO_FALTA_CUENTA_DE_SISTEMA,
  CUENTAS_DE_SISTEMA,
  type CuentaDeSistema,
} from "../dominio/cuentas";
import type { CuentaContable, Poliza } from "../dominio/tipos";
import {
  conteoPorTipoYEstado,
  cuentasAfectables,
  filtrarPolizas,
  kpisDelMes,
  mesesGenerables,
  operacionesSinPoliza,
  type FiltrosPolizas,
} from "./agregados";

const MOMENTO = "2026-12-01T10:00:00-06:00";
const HOY = "2026-12-07";

const CUENTAS: CuentaContable[] = [
  {
    id: "grupo",
    codigo: "1",
    nombre: "Grupo",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
  ...(Object.keys(CUENTAS_DE_SISTEMA) as CuentaDeSistema[]).map(
    (clave): CuentaContable => ({
      id: clave,
      codigo: CUENTAS_DE_SISTEMA[clave],
      nombre: clave,
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      rubro: "ACTIVO_CIRCULANTE",
      padreId: "grupo",
      activa: clave !== "GASTOS_GENERALES",
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
    }),
  ),
];

const CXC: CuentaPorCobrar[] = [
  {
    id: "cxc-1",
    sucursalId: "suc-001",
    folio: "A-2026-0001",
    descripcion: "Venta",
    fechaEmision: "2026-12-02",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 500,
    saldo: 660,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
];

const PAGOS: Pago[] = [
  {
    id: "pag-1",
    sucursalId: "suc-001",
    tipo: "COBRO",
    cuentaId: "cxc-1",
    monto: 500,
    fecha: "2026-12-04",
    metodo: "TRANSFERENCIA",
    registradoPor: "usr-003",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
];

function poliza(id: string, cambios: Partial<Poliza>): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    folio: id,
    tipo: "DIARIO",
    fecha: "2026-12-03",
    concepto: `Póliza ${id}`,
    estado: "APLICADA",
    origen: "MANUAL",
    movimientos: [],
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

const SEMBRADA = poliza("sembrada", { origen: "SEMILLA", fecha: "2026-11-28" });

const datos = (polizasTodas: Poliza[]) => ({
  cuentasPorCobrar: CXC,
  cuentasPorPagar: [],
  pagos: PAGOS,
  categorias: [],
  cuentas: CUENTAS,
  polizasTodas,
});

describe("operacionesSinPoliza", () => {
  it("el contador baja a cero tras generar", () => {
    const antes = operacionesSinPoliza(datos([SEMBRADA]), "2026-12", HOY);
    expect(antes).toEqual({
      cantidad: 2,
      fueraPorMoneda: 0,
      mesSembrado: false,
      aviso: null,
    });
    const generadas = polizasPorGenerar(
      CXC,
      [],
      PAGOS,
      [],
      CUENTAS,
      [SEMBRADA],
      "2026-12",
    ).polizas.map((nueva, indice) =>
      poliza(`auto-${indice}`, { ...nueva, origen: "AUTOMATICA" }),
    );
    const despues = operacionesSinPoliza(datos([SEMBRADA, ...generadas]), "2026-12", HOY);
    expect(despues.cantidad).toBe(0);
  });

  it("en un mes sembrado muestra 0 y lo marca como sembrado", () => {
    expect(operacionesSinPoliza(datos([SEMBRADA]), "2026-11", HOY)).toEqual({
      cantidad: 0,
      fueraPorMoneda: 0,
      mesSembrado: true,
      aviso: null,
    });
  });

  it("sin el catálogo (o sin una cuenta de sistema) avisa en vez de lanzar", () => {
    const sinCatalogo = { ...datos([SEMBRADA]), cuentas: [] };
    expect(operacionesSinPoliza(sinCatalogo, "2026-12", HOY)).toEqual({
      cantidad: 0,
      fueraPorMoneda: 0,
      mesSembrado: false,
      aviso: AVISO_FALTA_CUENTA_DE_SISTEMA,
    });
  });
});

describe("filtrarPolizas", () => {
  const polizas = [
    poliza("D-1", { tipo: "DIARIO", estado: "APLICADA", fecha: "2026-12-03" }),
    poliza("E-1", { tipo: "EGRESO", estado: "APLICADA", fecha: "2026-12-05" }),
    poliza("E-2", { tipo: "EGRESO", estado: "BORRADOR", fecha: "2026-12-06" }),
    poliza("E-3", { tipo: "EGRESO", estado: "APLICADA", fecha: "2026-11-20" }),
  ];
  const sin: FiltrosPolizas = { tipo: "TODOS", estado: "TODOS", mes: null, busqueda: "" };

  it("combina tipo, estado y mes", () => {
    const filtradas = filtrarPolizas(polizas, {
      tipo: "EGRESO",
      estado: "APLICADA",
      mes: "2026-12",
      busqueda: "",
    });
    expect(filtradas.map((p) => p.id)).toEqual(["E-1"]);
    expect(filtrarPolizas(polizas, { ...sin, tipo: "EGRESO" }).map((p) => p.id)).toEqual([
      "E-2",
      "E-1",
      "E-3",
    ]);
    expect(filtrarPolizas(polizas, { ...sin, busqueda: "d-1" }).map((p) => p.id)).toEqual(
      ["D-1"],
    );
  });

  it("cuenta las pestañas con los demás filtros aplicados", () => {
    const conteo = conteoPorTipoYEstado(polizas, { ...sin, mes: "2026-12" });
    expect(conteo.tipo).toEqual({ TODOS: 3, INGRESO: 0, EGRESO: 2, DIARIO: 1 });
    expect(conteo.estado).toEqual({ TODOS: 3, BORRADOR: 1, APLICADA: 2, CANCELADA: 0 });
    expect(kpisDelMes(polizas, "2026-12")).toEqual({ aplicadas: 2, borradores: 1 });
  });
});

describe("opciones", () => {
  it("ofrece solo los meses generables y las cuentas activas afectables", () => {
    expect(mesesGenerables([SEMBRADA], HOY)).toEqual(["2026-12"]);
    expect(mesesGenerables([], HOY, 3)).toEqual(["2026-12", "2026-11", "2026-10"]);
    const ids = cuentasAfectables(CUENTAS).map((cuenta) => cuenta.id);
    expect(ids).not.toContain("grupo");
    expect(ids).not.toContain("GASTOS_GENERALES");
    expect(ids).toHaveLength(8);
  });
});
