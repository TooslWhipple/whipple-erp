import { describe, expect, it } from "vitest";

import type { OrdenCompra, PartidaOrden } from "../dominio/tipos";
import {
  avanceDeRecepcion,
  conteoPorEstado,
  filtrarOrdenes,
  kpisOrdenes,
  recibidaSinFactura,
} from "./agregados";

const HOY = "2026-12-07";

function partida(
  id: string,
  cantidad: number,
  costo: number,
  recibida = 0,
): PartidaOrden {
  return {
    id,
    descripcion: id,
    unidad: "PZA",
    cantidad,
    costoUnitario: costo,
    cantidadRecibida: recibida,
  };
}

function orden(id: string, cambios: Partial<OrdenCompra> = {}): OrdenCompra {
  return {
    id,
    folio: `OC-2026-${id}`,
    proveedorId: "prov-0002",
    almacenId: "alm-0001",
    fecha: "2026-12-02",
    partidas: [partida("p1", 10, 100)],
    iva: 160,
    cancelada: false,
    emitidaPor: "usr-006",
    sucursalId: "suc-001",
    creadoEn: "2026-12-02T10:00:00",
    actualizadoEn: "2026-12-02T10:00:00",
    ...cambios,
  };
}

const ORDENES = [
  orden("0001"),
  orden("0002", { partidas: [partida("p1", 10, 100, 10)], cuentaPorPagarId: "cxp-0001" }),
  orden("0003", { partidas: [partida("p1", 10, 100, 10)] }),
  orden("0004", { partidas: [partida("p1", 10, 100, 4)] }),
  orden("0005", { cancelada: true }),
  orden("0006", { fecha: "2026-11-28" }),
];

describe("agregados de órdenes", () => {
  it("el avance de recepción es lo recibido sobre lo pedido por importe", () => {
    const mixta = orden("x", {
      partidas: [partida("p1", 10, 90, 10), partida("p2", 10, 10, 0)],
    });
    // Recibido 900 de 1,000 pedidos: 90 % aunque solo llegó la mitad de las piezas.
    expect(avanceDeRecepcion(mixta)).toBeCloseTo(0.9, 10);
    expect(avanceDeRecepcion(orden("y"))).toBe(0);
  });

  it("«recibidas sin factura» cuenta solo las recibidas totales sin cuenta por pagar", () => {
    expect(ORDENES.filter(recibidaSinFactura).map((o) => o.id)).toEqual(["0003"]);
    expect(kpisOrdenes(ORDENES, HOY).recibidasSinFactura).toBe(1);
  });

  it("las compras del mes no cuentan canceladas ni otros meses, y llevan IVA", () => {
    const kpis = kpisOrdenes(ORDENES, HOY);
    // 0001 a 0004, del mes y vigentes: 4 × 1,160.
    expect(kpis.comprasDelMes).toBe(4640);
    expect(kpis.abiertas).toBe(3);
    // Pendiente sin IVA: 0001 (1,000), 0004 (600) y 0006 (1,000).
    expect(kpis.importePorRecibir).toBe(2600);
  });

  it("cuenta y filtra por estado y por recibidas sin factura", () => {
    expect(conteoPorEstado(ORDENES)).toEqual({
      TODAS: 6,
      EMITIDA: 2,
      RECIBIDA_PARCIAL: 1,
      RECIBIDA: 2,
      CANCELADA: 1,
    });
    expect(
      filtrarOrdenes(ORDENES, { estado: "EMITIDA", soloSinFactura: false }).map(
        (o) => o.id,
      ),
    ).toEqual(["0001", "0006"]);
    expect(
      filtrarOrdenes(ORDENES, { estado: "TODAS", soloSinFactura: true }).map((o) => o.id),
    ).toEqual(["0003"]);
  });
});
