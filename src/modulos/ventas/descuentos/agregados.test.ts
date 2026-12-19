import { describe, expect, it } from "vitest";

import type { SolicitudDeDescuento } from "../dominio/descuentos";
import { unaAutorizacion } from "../dominio/fixtures";
import { conteoPorPestana, estadosDeSolicitudes, textoDeArticulos } from "./agregados";

const MOMENTO = "2026-12-01T09:00:00-06:00";

function unaSolicitud(id: string, pedidoId: string): SolicitudDeDescuento {
  return {
    id,
    folio: `SDD-${id}`,
    pedidoId,
    clienteId: "cli-1",
    tipoDeVenta: "CONTADO",
    partidas: [
      { indice: 0, piezas: 1, porcentaje: 5 },
      { indice: 1, piezas: 1, porcentaje: 5 },
    ],
    motivo: "ULTIMA_PIEZA",
    monto: 10,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("conteo por pestaña", () => {
  const solicitudes = [
    unaSolicitud("a", "ped-1"),
    unaSolicitud("b", "ped-2"),
    unaSolicitud("c", "ped-3"),
  ];
  const origen = (id: string) => ({ id, ruta: "", etiqueta: "" });
  const autorizaciones = [
    unaAutorizacion({ id: "aut-a", origen: origen("a") }),
    unaAutorizacion({ id: "aut-b", origen: origen("b") }),
    unaAutorizacion({ id: "aut-c", origen: origen("c"), estado: "AUTORIZADA" }),
  ];
  const pedidos = [
    { id: "ped-1", estado: "ABIERTO" as const },
    { id: "ped-2", estado: "CANCELADO" as const },
    { id: "ped-3", estado: "ABIERTO" as const },
  ];

  it("suma el total y una pendiente con el pedido cancelado cuenta como invalidada", () => {
    const estados = estadosDeSolicitudes(solicitudes, autorizaciones, pedidos);
    expect(estados.get("b")).toBe("INVALIDADA");
    const conteo = conteoPorPestana(estados);
    expect(conteo).toEqual({ PENDIENTE: 1, ACEPTADA: 1, RECHAZADA: 0, INVALIDADA: 1 });
    expect(Object.values(conteo).reduce((a, b) => a + b, 0)).toBe(solicitudes.length);
  });

  it("los artículos son las partidas de la solicitud", () => {
    expect(textoDeArticulos(solicitudes[0])).toBe("2 artículos");
  });
});
