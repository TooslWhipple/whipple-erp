import { describe, expect, it } from "vitest";

import type { OperacionContable } from "../dominio/estatus";
import { conteoPorPestana, filtrarOperaciones, kpisDeOperaciones } from "./agregados";

function operacion(
  id: string,
  tipo: OperacionContable["tipo"],
  estatus: OperacionContable["estatus"],
  conciliado = false,
): OperacionContable {
  return {
    id,
    tipo,
    origenTipo:
      tipo === "VENTA"
        ? "CXC"
        : tipo === "COMPRA"
          ? "CXP"
          : tipo === "COBRO"
            ? "COBRO"
            : "PAGO",
    origenId: id,
    sucursalId: "suc-001",
    folio: `F-${id}`,
    terceroId: "cli-1",
    fecha: "2026-12-05",
    importe: 1_000,
    deCfdi: false,
    estatus,
    conciliado,
  };
}

const OPERACIONES = [
  operacion("v1", "VENTA", "GENERADA"),
  operacion("c1", "COMPRA", "POR_CONFIRMAR"),
  operacion("co1", "COBRO", "PENDIENTE", true),
  operacion("p1", "PAGO", "GENERADA", true),
  operacion("v2", "VENTA", "PENDIENTE"),
];

describe("operaciones por estatus", () => {
  it("cada pestaña trae las suyas", () => {
    const ids = (pestana: Parameters<typeof filtrarOperaciones>[1]) =>
      filtrarOperaciones(OPERACIONES, pestana, "TODOS").map((o) => o.id);
    expect(ids("TODAS")).toHaveLength(5);
    expect(ids("PENDIENTES")).toEqual(["co1", "v2"]);
    expect(ids("POR_CONFIRMAR")).toEqual(["c1"]);
    expect(ids("GENERADAS")).toEqual(["v1", "p1"]);
  });

  it("el filtro por tipo recorta, también en los conteos", () => {
    expect(filtrarOperaciones(OPERACIONES, "TODAS", "VENTA").map((o) => o.id)).toEqual([
      "v1",
      "v2",
    ]);
    expect(conteoPorPestana(OPERACIONES, "VENTA")).toEqual({
      TODAS: 2,
      PENDIENTES: 1,
      POR_CONFIRMAR: 0,
      GENERADAS: 1,
    });
  });

  it("las conciliadas son solo cobros y pagos con movimiento conciliado", () => {
    const conVentaMarcada = [...OPERACIONES, operacion("v3", "VENTA", "GENERADA", true)];
    expect(kpisDeOperaciones(conVentaMarcada)).toMatchObject({
      operaciones: 6,
      generadas: 3,
      porConfirmar: 1,
      pendientes: 2,
      conciliadas: 2,
    });
  });
});
