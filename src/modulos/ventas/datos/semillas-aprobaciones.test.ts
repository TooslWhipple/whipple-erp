import { describe, expect, it } from "vitest";

import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";

import {
  autorizacionDeDescuento,
  estadoDeSolicitudDeDescuento,
  montoDeSolicitud,
  solicitudActiva,
} from "../dominio/descuentos";
import { visiblesPara } from "../dominio/visibilidad";
import {
  DESCUENTO_ACEPTADO,
  DESCUENTO_INVALIDADO,
  DESCUENTO_PENDIENTE,
  DESCUENTO_RECHAZADO,
  DESCUENTOS_DEMO,
  PEDIDO_DE_DESCUENTO_PENDIENTE,
  SUCURSAL_MATRIZ,
  VENDEDOR_MATRIZ,
  autorizacionesDemo,
} from "./demo";
import { semillaSolicitudesDeDescuento } from "./semillas-aprobaciones";
import { semillaPedidos } from "./semillas";

const FECHAS = ["2026-12-07", "2026-12-16", "2027-01-03"];

/** Las autorizaciones de demostración como las deja el núcleo: con id, folio y fechas. */
function autorizacionesSembradas(hoy: string): Autorizacion[] {
  const momento = `${hoy}T09:00:00-06:00`;
  return autorizacionesDemo(hoy).map((semilla, i) => ({
    ...semilla,
    id: `aut-${i + 1}`,
    folio: `AUT-${i + 1}`,
    creadoEn: momento,
    actualizadoEn: momento,
  }));
}

describe.each(FECHAS)("semilla de descuentos sembrada el %s", (hoy) => {
  const pedidos = new Map(semillaPedidos(hoy).map((p) => [p.id, p]));
  const solicitudes = semillaSolicitudesDeDescuento(hoy);
  const autorizaciones = autorizacionesSembradas(hoy);

  it("cada pedido de demo.ts existe, está abierto y es de su sucursal", () => {
    for (const descuento of DESCUENTOS_DEMO) {
      const pedido = pedidos.get(descuento.pedidoId);
      expect(pedido?.estado, descuento.pedidoId).toBe("ABIERTO");
      expect(pedido?.sucursalId, descuento.pedidoId).toBe(descuento.sucursalId);
    }
  });

  it("cada pedido lo ve quien pidió su descuento, sin ver el equipo", () => {
    for (const descuento of DESCUENTOS_DEMO) {
      const pedido = pedidos.get(descuento.pedidoId);
      expect(pedido, descuento.id).toBeDefined();
      if (pedido) {
        expect(
          visiblesPara([pedido], descuento.solicitadaPor, false),
          descuento.id,
        ).toHaveLength(1);
      }
    }
  });

  it("la pendiente es de la Matriz y la pidió el vendedor Andrés", () => {
    expect(DESCUENTO_PENDIENTE.pedidoId).toBe(PEDIDO_DE_DESCUENTO_PENDIENTE);
    expect(DESCUENTO_PENDIENTE.sucursalId).toBe(SUCURSAL_MATRIZ);
    expect(DESCUENTO_PENDIENTE.solicitadaPor).toBe(VENDEDOR_MATRIZ);
  });

  it("la semilla de solicitudes coincide con las autorizaciones cuatro contra cuatro", () => {
    expect(solicitudes.map((s) => s.id).sort()).toEqual(
      autorizaciones.map((a) => a.origen.id).sort(),
    );
    expect(solicitudes).toHaveLength(4);
  });

  it("cada fila da el estado esperado", () => {
    const esperado = new Map([
      [DESCUENTO_PENDIENTE.id, "PENDIENTE"],
      [DESCUENTO_ACEPTADO.id, "ACEPTADA"],
      [DESCUENTO_RECHAZADO.id, "RECHAZADA"],
      [DESCUENTO_INVALIDADO.id, "INVALIDADA"],
    ]);
    for (const solicitud of solicitudes) {
      expect(
        estadoDeSolicitudDeDescuento(
          solicitud,
          autorizacionDeDescuento(solicitud, autorizaciones),
          pedidos.get(solicitud.pedidoId),
        ),
      ).toBe(esperado.get(solicitud.id));
    }
  });

  it("no hay dos solicitudes activas sobre el mismo pedido", () => {
    const activas = solicitudes.filter((s) =>
      solicitudActiva(
        s,
        estadoDeSolicitudDeDescuento(
          s,
          autorizacionDeDescuento(s, autorizaciones),
          pedidos.get(s.pedidoId),
        ),
      ),
    );
    expect(new Set(activas.map((s) => s.pedidoId)).size).toBe(activas.length);
  });

  it("el monto de cada una cuadra con las partidas de su pedido", () => {
    for (const solicitud of solicitudes) {
      const pedido = pedidos.get(solicitud.pedidoId);
      expect(pedido).toBeDefined();
      if (pedido) {
        expect(montoDeSolicitud(pedido, solicitud.partidas), solicitud.id).toBe(
          solicitud.monto,
        );
      }
    }
  });

  it("el folio es SDD-AAAA-NNNN y el tipo de venta sale del cliente", () => {
    expect(solicitudes.every((s) => /^SDD-\d{4}-\d{4}$/.test(s.folio))).toBe(true);
    expect(new Set(solicitudes.map((s) => s.tipoDeVenta))).toEqual(
      new Set(["CONTADO", "CREDITO"]),
    );
  });
});
