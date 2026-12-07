import { describe, expect, it } from "vitest";

import type { MovimientoInventario } from "../dominio/tipos";
import { conteoPorClase, filtrarMovimientos, hayFiltrosMovimientos } from "./agregados";

function movimiento(
  id: string,
  fecha: string,
  cambios: Partial<MovimientoInventario> = {},
): MovimientoInventario {
  return {
    id,
    tipo: "ENTRADA",
    origen: "MANUAL",
    productoId: "prod-0001",
    almacenId: "alm-0001",
    fecha,
    cantidad: 1,
    costoUnitario: 1,
    referencia: id,
    registradoPor: "usr-006",
    sucursalId: "suc-001",
    creadoEn: `${fecha}T10:00:00`,
    actualizadoEn: `${fecha}T10:00:00`,
    ...cambios,
  };
}

const MOVIMIENTOS = [
  movimiento("m1", "2026-11-01"),
  movimiento("m2", "2026-11-05", { tipo: "SALIDA" }),
  movimiento("m3", "2026-11-03", { origen: "AJUSTE", motivo: "Merma" }),
  movimiento("m4", "2026-11-04", { origen: "TRASPASO", almacenId: "alm-0003" }),
  movimiento("m5", "2026-11-02", { origen: "ORDEN_COMPRA" }),
];

describe("filtros de movimientos", () => {
  it("ordena del más reciente al más antiguo y filtra por clase, almacén y fechas", () => {
    expect(filtrarMovimientos(MOVIMIENTOS, { clase: "TODOS" }).map((m) => m.id)).toEqual([
      "m2",
      "m4",
      "m3",
      "m5",
      "m1",
    ]);
    expect(
      filtrarMovimientos(MOVIMIENTOS, { clase: "ENTRADA" }).map((m) => m.id),
    ).toEqual(["m5", "m1"]);
    expect(
      filtrarMovimientos(MOVIMIENTOS, {
        clase: "TODOS",
        almacenId: "alm-0001",
        desde: "2026-11-02",
        hasta: "2026-11-04",
      }).map((m) => m.id),
    ).toEqual(["m3", "m5"]);
  });

  it("cuenta cada pestaña con los demás filtros", () => {
    expect(
      conteoPorClase(MOVIMIENTOS, { clase: "SALIDA", almacenId: "alm-0001" }),
    ).toEqual({
      TODOS: 4,
      ENTRADA: 2,
      SALIDA: 1,
      AJUSTE: 1,
      TRASPASO: 0,
    });
    expect(hayFiltrosMovimientos({ clase: "TODOS" })).toBe(false);
    expect(hayFiltrosMovimientos({ clase: "TODOS", desde: "2026-11-01" })).toBe(true);
  });
});
