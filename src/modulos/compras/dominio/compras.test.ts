import { describe, expect, it } from "vitest";

import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  avanceDeRecepcion,
  comprasPorProveedor,
  estadoDeOrden,
  importePorRecibir,
  ivaDeSubtotal,
  pendientePorRecibir,
  totalRecibidoDeOrden,
  totalesDeOrden,
  transicionRequisicion,
  validarRecepcion,
} from "./compras";
import type { OrdenCompra, PartidaOrden } from "./tipos";

function partida(
  id: string,
  cantidad: number,
  costo: number,
  recibida = 0,
): PartidaOrden {
  return {
    id,
    productoId: `prod-${id}`,
    descripcion: `Partida ${id}`,
    unidad: "PZA",
    cantidad,
    costoUnitario: costo,
    cantidadRecibida: recibida,
  };
}

function orden(cambios: Partial<OrdenCompra> = {}): OrdenCompra {
  const partidas = cambios.partidas ?? [partida("p1", 10, 100), partida("p2", 4, 25)];
  return {
    id: "ord-0001",
    folio: "OC-2026-0001",
    proveedorId: "prov-0002",
    almacenId: "alm-0001",
    fecha: "2026-12-01",
    partidas,
    iva: ivaDeSubtotal(1100),
    cancelada: false,
    emitidaPor: "usr-006",
    sucursalId: "suc-001",
    creadoEn: "2026-12-01T10:00:00",
    actualizadoEn: "2026-12-01T10:00:00",
    ...cambios,
  };
}

describe("órdenes de compra", () => {
  it("calcula subtotal, IVA guardado y total", () => {
    expect(totalesDeOrden(orden())).toEqual({ subtotal: 1100, iva: 176, total: 1276 });
  });

  it("deriva el estado de lo recibido", () => {
    expect(estadoDeOrden(orden())).toBe("EMITIDA");
    expect(
      estadoDeOrden(orden({ partidas: [partida("p1", 10, 1, 3), partida("p2", 2, 1)] })),
    ).toBe("RECIBIDA_PARCIAL");
    expect(estadoDeOrden(orden({ partidas: [partida("p1", 10, 1, 10)] }))).toBe(
      "RECIBIDA",
    );
    expect(estadoDeOrden(orden({ cancelada: true }))).toBe("CANCELADA");
  });

  it("calcula lo pendiente por partida y el importe por recibir sin canceladas", () => {
    const parcial = orden({
      partidas: [partida("p1", 10, 100, 4), partida("p2", 4, 25, 4)],
    });
    expect(pendientePorRecibir(parcial)).toEqual([
      { partidaId: "p1", pendiente: 6, importe: 600 },
      { partidaId: "p2", pendiente: 0, importe: 0 },
    ]);
    expect(importePorRecibir([parcial, orden({ cancelada: true }), orden()])).toBe(1700);
  });

  it("valida la recepción contra lo pendiente", () => {
    const parcial = orden({
      partidas: [partida("p1", 10, 100, 4), partida("p2", 4, 25, 4)],
    });
    expect(
      validarRecepcion(parcial, [
        { partidaId: "p1", cantidad: 6 },
        { partidaId: "p2", cantidad: 0 },
      ]),
    ).toEqual([{ partidaId: "p1", cantidad: 6 }]);
    expect(() => validarRecepcion(parcial, [{ partidaId: "p1", cantidad: 7 }])).toThrow(
      /solo faltan 6/,
    );
    expect(() => validarRecepcion(parcial, [{ partidaId: "p2", cantidad: 1 }])).toThrow(
      /ya se recibió completa/,
    );
    expect(() => validarRecepcion(parcial, [{ partidaId: "p1", cantidad: 0 }])).toThrow(
      "Captura la cantidad recibida de al menos una partida.",
    );
    expect(() => validarRecepcion(parcial, [])).toThrow(ErrorDeNegocio);
  });

  it("el avance de recepción va por importe", () => {
    expect(
      avanceDeRecepcion(
        orden({ partidas: [partida("p1", 10, 100, 5), partida("p2", 10, 0)] }),
      ),
    ).toBe(0.5);
  });

  it("suma compras por proveedor en el rango, con IVA y sin canceladas, de mayor a menor", () => {
    const ordenes = [
      orden({ id: "a", proveedorId: "x", fecha: "2026-12-01" }),
      orden({ id: "b", proveedorId: "y", fecha: "2026-12-05", iva: 0 }),
      orden({ id: "c", proveedorId: "y", fecha: "2026-12-06", iva: 0 }),
      orden({ id: "d", proveedorId: "x", fecha: "2026-12-02", cancelada: true }),
      orden({ id: "e", proveedorId: "z", fecha: "2026-11-30" }),
    ];
    expect(comprasPorProveedor(ordenes, "2026-12-01", "2026-12-06")).toEqual([
      { proveedorId: "y", total: 2200, ordenes: 2 },
      { proveedorId: "x", total: 1276, ordenes: 1 },
    ]);
  });
});

describe("transiciones de requisición", () => {
  it("permite solo las transiciones de la decisión 13", () => {
    expect(transicionRequisicion("BORRADOR", "SOLICITAR")).toBe("SOLICITADA");
    expect(transicionRequisicion("SOLICITADA", "APROBAR")).toBe("APROBADA");
    expect(transicionRequisicion("SOLICITADA", "RECHAZAR")).toBe("RECHAZADA");
    expect(transicionRequisicion("APROBADA", "ORDENAR")).toBe("ORDENADA");
    expect(() => transicionRequisicion("BORRADOR", "APROBAR")).toThrow(ErrorDeNegocio);
    expect(() => transicionRequisicion("RECHAZADA", "SOLICITAR")).toThrow(ErrorDeNegocio);
    expect(() => transicionRequisicion("ORDENADA", "ORDENAR")).toThrow(
      "No se puede generar la orden de una requisición ordenada.",
    );
  });
});

describe("totalRecibidoDeOrden", () => {
  it("suma lo recibido por su costo más el IVA proporcional de la orden", () => {
    const orden = { partidas: [partida("p1", 10, 100, 6)], iva: 160 };
    expect(totalRecibidoDeOrden(orden)).toBe(696);
    expect(totalesDeOrden(orden).total).toBe(1_160);
  });

  it("sin nada recibido da cero", () => {
    expect(totalRecibidoDeOrden({ partidas: [partida("p1", 10, 100)], iva: 160 })).toBe(
      0,
    );
  });

  it("con subtotal pedido en cero el IVA es cero", () => {
    expect(totalRecibidoDeOrden({ partidas: [partida("p1", 0, 100)], iva: 160 })).toBe(0);
    expect(totalRecibidoDeOrden({ partidas: [partida("p1", 4, 0, 4)], iva: 16 })).toBe(0);
  });
});
