import { describe, expect, it } from "vitest";

import type {
  CuentaPorCobrar,
  CuentaPorPagar,
  MovimientoBancario,
  Pago,
} from "@/modulos/finanzas";

import { estatusDeOperaciones, resumenDeEstatus } from "./estatus";
import type { Poliza } from "./tipos";

const MOMENTO = "2026-12-01T10:00:00-06:00";
const MES = "2026-12";

const BASE = {
  sucursalId: "suc-001",
  descripcion: "Prueba",
  fechaEmision: "2026-12-03",
  subtotal: 1000,
  iva: 160,
  total: 1160,
  pagado: 0,
  saldo: 1160,
  moneda: "MXN" as const,
  cancelada: false,
  origen: "MANUAL" as const,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

const venta: CuentaPorCobrar = { ...BASE, id: "cxc-1", folio: "A-1", clienteId: "cli-1" };
const enDolares: CuentaPorCobrar = {
  ...BASE,
  id: "cxc-2",
  folio: "A-2",
  clienteId: "cli-2",
  moneda: "USD",
};
const compra: CuentaPorPagar = {
  ...BASE,
  id: "cxp-1",
  folio: "R-1",
  proveedorId: "prov-1",
  origen: "BUZON_SAT",
};
const cobro: Pago = {
  id: "pag-1",
  sucursalId: "suc-001",
  tipo: "COBRO",
  cuentaId: "cxc-1",
  monto: 500,
  fecha: "2026-12-05",
  metodo: "TRANSFERENCIA",
  cuentaBancariaId: "cb-1",
  registradoPor: "usr-003",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};
const movimiento: MovimientoBancario = {
  id: "mov-1",
  sucursalId: "suc-001",
  cuentaBancariaId: "cb-1",
  fecha: "2026-12-05",
  concepto: "Cobro",
  tipo: "INGRESO",
  monto: 500,
  conciliado: true,
  pagoId: "pag-1",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function poliza(
  id: string,
  origenTipo: Poliza["origenTipo"],
  origenId: string,
  estado: Poliza["estado"],
): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    folio: `D-2026-${id}`,
    tipo: "DIARIO",
    fecha: "2026-12-03",
    concepto: "Póliza",
    estado,
    origen: "AUTOMATICA",
    origenTipo,
    origenId,
    movimientos: [],
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("estatusDeOperaciones", () => {
  const operaciones = estatusDeOperaciones(
    [venta, enDolares],
    [compra],
    [cobro],
    [movimiento],
    [
      poliza("1", "CXC", "cxc-1", "APLICADA"),
      poliza("2", "CXP", "cxp-1", "BORRADOR"),
      poliza("3", "COBRO", "pag-1", "CANCELADA"),
    ],
    MES,
  );
  const de = (id: string) => operaciones.find((operacion) => operacion.id === id);

  it("cada fila trae su estatus de póliza", () => {
    expect(de("CXC:cxc-1")).toMatchObject({
      tipo: "VENTA",
      estatus: "GENERADA",
      polizaFolio: "D-2026-1",
    });
    expect(de("CXP:cxp-1")).toMatchObject({
      tipo: "COMPRA",
      estatus: "POR_CONFIRMAR",
      deCfdi: true,
    });
    expect(de("COBRO:pag-1")).toMatchObject({ tipo: "COBRO", estatus: "PENDIENTE" });
    expect(de("COBRO:pag-1")?.polizaId).toBeUndefined();
    expect(de("CXC:cxc-2")).toMatchObject({ estatus: "FUERA_DE_MONEDA" });
  });

  it("solo el cobro con movimiento conciliado sale conciliado", () => {
    expect(
      operaciones.filter((operacion) => operacion.conciliado).map((o) => o.id),
    ).toEqual(["COBRO:pag-1"]);
  });

  it("el resumen cuenta uno de cada estatus", () => {
    expect(resumenDeEstatus(operaciones)).toEqual({
      operaciones: 4,
      generadas: 1,
      porConfirmar: 1,
      pendientes: 1,
      fueraDeMoneda: 1,
      conciliadas: 1,
    });
  });

  it("no trae operaciones de otro mes ni cuentas canceladas", () => {
    const otras = estatusDeOperaciones(
      [
        { ...venta, fechaEmision: "2026-11-30" },
        { ...enDolares, cancelada: true },
      ],
      [],
      [],
      [],
      [],
      MES,
    );
    expect(otras).toEqual([]);
  });
});
