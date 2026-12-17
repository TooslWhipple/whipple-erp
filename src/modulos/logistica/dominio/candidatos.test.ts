import { describe, expect, it } from "vitest";

import type { Pedido } from "@/modulos/ventas";

import {
  pedidosPorRepartir,
  proponerVisitas,
  type CandidatoDeVisita,
} from "./candidatos";
import { crearParada, crearRuta } from "./fixtures";

const HOY = "2026-06-10";

function pedido(id: string, parcial: Partial<Pedido> = {}): Pedido {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: "2026-06-01T09:00:00-06:00",
    actualizadoEn: "2026-06-01T09:00:00-06:00",
    folio: `PED-${id}`,
    fecha: "2026-06-01",
    vendedorId: "usr-010",
    partidas: [],
    tasaIva: 0.16,
    subtotal: 1000,
    descuento: 0,
    iva: 160,
    total: 1160,
    clienteId: `cli-${id}`,
    fechaEntrega: "2026-06-12",
    estado: "ABIERTO",
    ...parcial,
  };
}

function rutaCon(
  pedidoId: string,
  estado: Parameters<typeof crearParada>[1],
  cancelada = false,
) {
  return crearRuta({
    tipo: "REPARTO",
    estado: cancelada ? "CANCELADA" : "PROGRAMADA",
    paradas: [crearParada(1, { pedidoId, ...estado })],
  });
}

describe("pedidosPorRepartir", () => {
  it("no ofrece cancelados, facturados ni los que van más allá del horizonte", () => {
    const ids = pedidosPorRepartir(
      [
        pedido("a"),
        pedido("b", { estado: "CANCELADO" }),
        pedido("c", { estado: "FACTURADO" }),
        pedido("d", { fechaEntrega: "2026-06-18" }),
        pedido("e", { fechaEntrega: undefined }),
      ],
      [],
      HOY,
    ).map((p) => p.id);
    expect(ids).toEqual(["a"]);
  });

  it("no ofrece uno en una ruta programada pero sí uno no entregado", () => {
    const ids = pedidosPorRepartir(
      [pedido("a"), pedido("b")],
      [rutaCon("a", { estado: "PENDIENTE" }), rutaCon("b", { estado: "NO_ENTREGADA" })],
      HOY,
    ).map((p) => p.id);
    expect(ids).toEqual(["b"]);
  });

  it("no vuelve a ofrecer uno entregado aunque su ruta se cancelara", () => {
    const ids = pedidosPorRepartir(
      [pedido("a"), pedido("b")],
      [
        rutaCon("a", { estado: "ENTREGADA" }, true),
        rutaCon("b", { estado: "PENDIENTE" }, true),
      ],
      HOY,
    ).map((p) => p.id);
    expect(ids).toEqual(["b"]);
  });

  it("pone primero a los vencidos", () => {
    const ids = pedidosPorRepartir(
      [
        pedido("a", { fechaEntrega: "2026-06-15" }),
        pedido("b", { fechaEntrega: "2026-06-02" }),
      ],
      [],
      HOY,
    ).map((p) => p.id);
    expect(ids).toEqual(["b", "a"]);
  });
});

describe("proponerVisitas", () => {
  const candidato = (
    clienteId: string,
    prioridad: CandidatoDeVisita["prioridad"],
    motivo = "Visita de seguimiento",
  ): CandidatoDeVisita => ({ clienteId, prioridad, motivo });

  it("pone primero la prioridad alta y no repite cliente", () => {
    const propuesta = proponerVisitas([
      candidato("c1", "BAJA"),
      candidato("c2", "ALTA", "Cotización por vencer"),
      candidato("c1", "MEDIA", "Recompra"),
    ]);
    expect(propuesta.map((c) => [c.clienteId, c.prioridad])).toEqual([
      ["c2", "ALTA"],
      ["c1", "MEDIA"],
    ]);
  });

  it("corta en 12", () => {
    const muchos = Array.from({ length: 20 }, (_, i) => candidato(`c${i}`, "BAJA"));
    expect(proponerVisitas(muchos)).toHaveLength(12);
  });
});
