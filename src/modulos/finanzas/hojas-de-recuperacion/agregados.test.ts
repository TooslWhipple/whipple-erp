import { describe, expect, it } from "vitest";

import type { HojaDeRecuperacion } from "../dominio/hojas-recuperacion";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { cuentasElegibles, filasDeHojas, filtrarHojas } from "./agregados";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00";

function cuenta(id: string, cambios: Partial<CuentaPorCobrar> = {}): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: `A-${id}`,
    descripcion: "Venta",
    fechaEmision: "2026-10-01",
    fechaVencimiento: "2026-11-01",
    subtotal: 1_000,
    iva: 0,
    total: 1_000,
    pagado: 0,
    saldo: 1_000,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId: "cli-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function hoja(
  id: string,
  cuentaId: string,
  estado: HojaDeRecuperacion["estado"],
): HojaDeRecuperacion {
  return {
    id,
    sucursalId: "suc-001",
    folio: `HR-2026-${id}`,
    tipo: "MERCANCIA",
    origen: "COBRANZA",
    cuentaId,
    clienteId: "cli-1",
    concepto: "Rotomartillo",
    monto: 800,
    estado,
    creadoEn: `2026-12-${id}T10:00:00`,
    actualizadoEn: `2026-12-${id}T10:00:00`,
  };
}

const CUENTAS = [cuenta("c1"), cuenta("c2"), cuenta("c3"), cuenta("c4")];
const HOJAS = [
  hoja("01", "c1", "PENDIENTE"),
  hoja("02", "c2", "PROGRAMADA"),
  hoja("03", "c3", "RECUPERADA"),
  hoja("04", "c3", "CANCELADA"),
];

describe("agregados de hojas de recuperación", () => {
  const filas = filasDeHojas(HOJAS, CUENTAS, new Map());

  it("cada pestaña trae las suyas y Todas incluye las canceladas", () => {
    const ids = (pestana: Parameters<typeof filtrarHojas>[1]) =>
      filtrarHojas(filas, pestana, "").map((fila) => fila.hoja.id);
    expect(ids("PENDIENTES")).toEqual(["01"]);
    expect(ids("PROGRAMADAS")).toEqual(["02"]);
    expect(ids("RECUPERADAS")).toEqual(["03"]);
    expect(ids("TODAS")).toEqual(["04", "03", "02", "01"]);
  });

  it("la búsqueda por folio de factura recorta", () => {
    expect(filtrarHojas(filas, "TODAS", "A-c2").map((fila) => fila.hoja.id)).toEqual([
      "02",
    ]);
  });

  it("las elegibles son las vencidas con saldo y sin hoja abierta", () => {
    expect(
      cuentasElegibles(
        [
          ...CUENTAS,
          cuenta("c5", { saldo: 0 }),
          cuenta("c6", { fechaVencimiento: "2026-12-31" }),
        ],
        HOJAS,
        HOY,
      ).map((c) => c.id),
    ).toEqual(["c3", "c4"]);
  });
});
