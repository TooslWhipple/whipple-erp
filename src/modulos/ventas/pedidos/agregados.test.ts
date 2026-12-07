import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import type { Cotizacion, Pedido } from "../dominio/tipos";
import {
  conteoPorEstado,
  cotizacionesParaPedido,
  kpisPedidos,
  pedidosVisibles,
} from "./agregados";

const HOY = "2026-12-07";

function pedido(cambios: Partial<Pedido> = {}): Pedido {
  return {
    id: "ped-0001",
    sucursalId: "suc-001",
    folio: "PED-2026-0001",
    fecha: "2026-12-01",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    partidas: [],
    tasaIva: TASA_IVA,
    subtotal: 100,
    descuento: 0,
    iva: 16,
    total: 116,
    estado: "ABIERTO",
    creadoEn: "2026-12-01T10:00:00",
    actualizadoEn: "2026-12-01T10:00:00",
    ...cambios,
  };
}

const PEDIDOS = [
  pedido({ id: "p1", folio: "PED-2026-0001", fecha: "2026-11-07", total: 1_000 }),
  pedido({ id: "p2", folio: "PED-2026-0002", total: 500, vendedorId: "usr-011" }),
  pedido({ id: "p3", estado: "FACTURADO", total: 9_000 }),
  pedido({ id: "p4", estado: "CANCELADO", total: 7_000, cotizacionId: "c2" }),
];

describe("pedidos", () => {
  it("los KPIs cuentan solo los abiertos y señalan el más antiguo", () => {
    expect(kpisPedidos(PEDIDOS, HOY)).toEqual({
      abiertos: 2,
      porFacturar: 1_500,
      masAntiguo: { folio: "PED-2026-0001", diasAbierto: 30 },
    });
    expect(kpisPedidos([], HOY).masAntiguo).toBeNull();
  });

  it("cuenta por estado", () => {
    expect(conteoPorEstado(PEDIDOS)).toEqual({
      TODOS: 4,
      ABIERTO: 2,
      FACTURADO: 1,
      CANCELADO: 1,
    });
  });

  it("un vendedor sin ver-equipo solo ve los suyos", () => {
    expect(
      pedidosVisibles(PEDIDOS, { usuarioId: "usr-011", verEquipo: false }, "usr-010"),
    ).toHaveLength(1);
  });

  it("ofrece cotizaciones aceptadas con cliente y sin pedido vigente", () => {
    const base = { estado: "ACEPTADA", clienteId: "cli-0001" } as Cotizacion;
    const cotizaciones = [
      { ...base, id: "c1" },
      { ...base, id: "c2" },
      { ...base, id: "c3", clienteId: undefined, prospectoId: "pros-0001" },
      { ...base, id: "c4", estado: "ENVIADA" },
      { ...base, id: "c5" },
    ] as Cotizacion[];
    const pedidos = [...PEDIDOS, pedido({ id: "p5", cotizacionId: "c5" })];
    expect(cotizacionesParaPedido(cotizaciones, pedidos).map((c) => c.id)).toEqual([
      "c1",
      "c2",
    ]);
  });
});
