import { describe, expect, it } from "vitest";

import type { CuentaPorPagar, FacturaSat } from "@/modulos/finanzas";

import type { Poliza } from "../dominio/tipos";
import { cfdiPorSugerirDelMes, filasPorConfirmar, kpisPorConfirmar } from "./agregados";

const HOY = "2026-12-15";

function cuenta(id: string, cambios: Partial<CuentaPorPagar> = {}): CuentaPorPagar {
  return {
    id,
    sucursalId: "suc-001",
    folio: `R-${id}`,
    descripcion: "CFDI",
    fechaEmision: "2026-12-10",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "BUZON_SAT",
    origenId: `fac-${id}`,
    proveedorId: "prov-1",
    creadoEn: `${HOY}T09:00:00-06:00`,
    actualizadoEn: `${HOY}T09:00:00-06:00`,
    ...cambios,
  };
}

function poliza(id: string, cambios: Partial<Poliza>): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    folio: `D-2026-${id}`,
    tipo: "DIARIO",
    fecha: "2026-12-10",
    concepto: "Cuenta por pagar",
    estado: "BORRADOR",
    origen: "AUTOMATICA",
    movimientos: [
      { cuentaId: "gasto", cargo: 1_000, abono: 0 },
      { cuentaId: "iva", cargo: 160, abono: 0 },
      { cuentaId: "prov", cargo: 0, abono: 1_160 },
    ],
    creadoEn: `${HOY}T10:00:00-06:00`,
    actualizadoEn: `${HOY}T10:00:00-06:00`,
    ...cambios,
  };
}

const factura: FacturaSat = {
  id: "fac-cxp-1",
  tipo: "RECIBIDA",
  uuid: "12345678-ABCD",
  folio: "F-001",
  fecha: "2026-12-10",
  rfcEmisor: "AAA010101AAA",
  nombreEmisor: "Proveedor",
  rfcReceptor: "GDE010101AAA",
  nombreReceptor: "Grupo Demo",
  concepto: "Material",
  subtotal: 1_000,
  iva: 160,
  total: 1_160,
  moneda: "MXN",
  estado: "REGISTRADA",
  cuentaId: "cxp-1",
  creadoEn: `${HOY}T08:00:00-06:00`,
  actualizadoEn: `${HOY}T08:00:00-06:00`,
};

describe("filasPorConfirmar y kpisPorConfirmar", () => {
  const cuentas = [
    cuenta("cxp-1"),
    cuenta("cxp-2"),
    cuenta("cxp-3", { cancelada: true }),
  ];
  const polizas = [
    poliza("hoy", { origenTipo: "CXP", origenId: "cxp-2" }),
    poliza("antigua", {
      origenTipo: "CXP",
      origenId: "cxp-1",
      creadoEn: "2026-12-11T10:00:00-06:00",
    }),
    poliza("cancelada", {
      origenTipo: "CXP",
      origenId: "cxp-3",
      creadoEn: `${HOY}T11:00:00-06:00`,
    }),
    poliza("manual", { origen: "MANUAL" }),
    poliza("aplicada", { estado: "APLICADA", origenTipo: "CXP", origenId: "cxp-9" }),
  ];
  const filas = filasPorConfirmar(
    polizas,
    [],
    cuentas,
    [factura],
    new Map([["prov-1", "Aceros del Norte"]]),
    HOY,
  );

  it("trae solo las tres sugeridas, la más antigua primero", () => {
    expect(filas.map((fila) => fila.poliza.id)).toEqual(["antigua", "hoy", "cancelada"]);
    expect(filas[0]).toMatchObject({
      antiguedad: 4,
      tercero: "Aceros del Norte",
      tipo: "EGRESO_POR_COMPRA",
      importe: 1_160,
    });
    expect(filas[0].factura?.uuid).toBe("12345678-ABCD");
  });

  it("la de la cuenta cancelada no se confirma ni se ajusta, y trae su motivo", () => {
    const cancelada = filas.find((fila) => fila.poliza.id === "cancelada");
    expect(cancelada?.motivo).toContain("se canceló");
    expect(filas.filter((fila) => fila.motivo === undefined)).toHaveLength(2);
  });

  it("los indicadores cuentan 3 por confirmar y su importe", () => {
    expect(kpisPorConfirmar(filas, polizas, HOY)).toEqual({
      porConfirmar: 3,
      importe: 3_480,
      masAntigua: 4,
      confirmadasHoy: 0,
    });
  });

  it("una sugerida confirmada hoy cuenta como confirmada hoy", () => {
    const confirmada = poliza("conf", {
      estado: "APLICADA",
      origenTipo: "CXP",
      origenId: "cxp-1",
      creadoEn: "2026-12-14T10:00:00-06:00",
      actualizadoEn: `${HOY}T12:00:00-06:00`,
    });
    expect(kpisPorConfirmar([], [confirmada], HOY).confirmadasHoy).toBe(1);
  });
});

describe("cfdiPorSugerirDelMes", () => {
  it("cuenta los CFDI del mes sin póliza", () => {
    expect(
      cfdiPorSugerirDelMes(
        [],
        [cuenta("cxp-1"), cuenta("cxp-2", { fechaEmision: "2026-11-30" })],
        [],
        "2026-12",
        HOY,
      ),
    ).toBe(1);
  });
});
