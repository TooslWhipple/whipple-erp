import { describe, expect, it } from "vitest";

import {
  TIPO_AUTORIZACION_DESCUENTO,
  errorDeSolicitud,
  estadoDeSolicitudDeDescuento,
  filtrarSolicitudesDeDescuento,
  montoDeSolicitud,
  partidasConDescuento,
  solicitudDeAutorizacionDescuento,
  tipoDeVentaDeCliente,
  type EntradaDeDescuento,
  type SolicitudDeDescuento,
} from "./descuentos";
import { unPedido, unaAutorizacion } from "./fixtures";

const MOMENTO = "2026-12-01T09:00:00-06:00";

function unaSolicitud(parcial: Partial<SolicitudDeDescuento> = {}): SolicitudDeDescuento {
  return {
    id: "sdd-1",
    folio: "SDD-2026-0001",
    pedidoId: "ped-1",
    clienteId: "cli-1",
    tipoDeVenta: "CONTADO",
    partidas: [{ indice: 0, piezas: 2, porcentaje: 10 }],
    motivo: "ULTIMA_PIEZA",
    monto: 20,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

const ENTRADA: EntradaDeDescuento = {
  partidas: [{ indice: 0, piezas: 2, porcentaje: 10 }],
  motivo: "ULTIMA_PIEZA",
};

describe("reglas de la solicitud", () => {
  it("porcentaje 40 pasa y 40.01 falla", () => {
    const pedido = unPedido();
    const conTope = { ...ENTRADA, partidas: [{ indice: 0, piezas: 1, porcentaje: 40 }] };
    expect(errorDeSolicitud(pedido, conTope, [], [])).toBeNull();
    const deMas = { ...ENTRADA, partidas: [{ indice: 0, piezas: 1, porcentaje: 40.01 }] };
    expect(errorDeSolicitud(pedido, deMas, [], [])).toMatch(/40%/);
  });

  it("«Otro» sin nota falla y con nota pasa", () => {
    const pedido = unPedido();
    expect(errorDeSolicitud(pedido, { ...ENTRADA, motivo: "OTRO" }, [], [])).toMatch(
      /nota/,
    );
    expect(
      errorDeSolicitud(
        pedido,
        { ...ENTRADA, motivo: "OTRO", nota: "Cliente fiel" },
        [],
        [],
      ),
    ).toBeNull();
  });

  it("piezas de más, partida repetida o inexistente y pedido cerrado fallan", () => {
    const pedido = unPedido();
    const piezasDeMas = {
      ...ENTRADA,
      partidas: [{ indice: 0, piezas: 5, porcentaje: 5 }],
    };
    expect(errorDeSolicitud(pedido, piezasDeMas, [], [])).toMatch(/de 1 a 4/);
    const repetida = {
      ...ENTRADA,
      partidas: [ENTRADA.partidas[0], ENTRADA.partidas[0]],
    };
    expect(errorDeSolicitud(pedido, repetida, [], [])).toMatch(/dos veces/);
    const inexistente = {
      ...ENTRADA,
      partidas: [{ indice: 7, piezas: 1, porcentaje: 5 }],
    };
    expect(errorDeSolicitud(pedido, inexistente, [], [])).toMatch(/no existe/);
    expect(errorDeSolicitud(unPedido({ estado: "CANCELADO" }), ENTRADA, [], [])).toMatch(
      /abierto/,
    );
  });

  it("una segunda solicitud con la primera pendiente falla y con la primera rechazada pasa", () => {
    const pedido = unPedido();
    const primera = unaSolicitud();
    const pendiente = unaAutorizacion({
      origen: { id: "sdd-1", ruta: "", etiqueta: "" },
    });
    expect(errorDeSolicitud(pedido, ENTRADA, [primera], [pendiente])).toMatch(
      /SDD-2026-0001/,
    );
    const rechazada = { ...pendiente, estado: "RECHAZADA" as const };
    expect(errorDeSolicitud(pedido, ENTRADA, [primera], [rechazada])).toBeNull();
  });
});

describe("descuento aplicado", () => {
  it("10% sobre 2 de 4 piezas suma 5 puntos a la línea", () => {
    const [primera, segunda] = partidasConDescuento(unPedido(), ENTRADA.partidas);
    expect(primera.descuento).toBe(5);
    expect(segunda.descuento).toBe(0);
    expect(montoDeSolicitud(unPedido(), ENTRADA.partidas)).toBe(20);
  });

  it("nunca pasa de 100", () => {
    const pedido = unPedido({
      partidas: [{ ...unPedido().partidas[0], descuento: 90, cantidad: 1 }],
    });
    const [partida] = partidasConDescuento(pedido, [
      { indice: 0, piezas: 1, porcentaje: 40 },
    ]);
    expect(partida.descuento).toBe(100);
  });
});

describe("estado derivado", () => {
  const solicitud = unaSolicitud();

  it("una pendiente con el pedido cancelado es invalidada", () => {
    expect(
      estadoDeSolicitudDeDescuento(solicitud, unaAutorizacion(), { estado: "CANCELADO" }),
    ).toBe("INVALIDADA");
    expect(
      estadoDeSolicitudDeDescuento(solicitud, unaAutorizacion(), { estado: "ABIERTO" }),
    ).toBe("PENDIENTE");
  });

  it("una aceptada con el pedido cancelado sigue aceptada", () => {
    expect(
      estadoDeSolicitudDeDescuento(solicitud, unaAutorizacion({ estado: "AUTORIZADA" }), {
        estado: "CANCELADO",
      }),
    ).toBe("ACEPTADA");
  });

  it("rechazada, cancelada y retirada a mano", () => {
    expect(
      estadoDeSolicitudDeDescuento(solicitud, unaAutorizacion({ estado: "RECHAZADA" }), {
        estado: "ABIERTO",
      }),
    ).toBe("RECHAZADA");
    expect(
      estadoDeSolicitudDeDescuento(solicitud, unaAutorizacion({ estado: "CANCELADA" }), {
        estado: "ABIERTO",
      }),
    ).toBe("INVALIDADA");
    expect(
      estadoDeSolicitudDeDescuento(
        { ...solicitud, invalidadaEn: MOMENTO },
        unaAutorizacion(),
        { estado: "ABIERTO" },
      ),
    ).toBe("INVALIDADA");
  });

  it("filtra por pestaña con el estado ya derivado", () => {
    const otra = unaSolicitud({ id: "sdd-2" });
    const estados = new Map([
      ["sdd-1", "PENDIENTE" as const],
      ["sdd-2", "ACEPTADA" as const],
    ]);
    expect(filtrarSolicitudesDeDescuento([solicitud, otra], estados, "ACEPTADA")).toEqual(
      [otra],
    );
  });
});

describe("autorización y tipo de venta", () => {
  it("la autorización tiene la solicitud como origen y el monto como importe", () => {
    const pedida = solicitudDeAutorizacionDescuento(unaSolicitud(), "Última pieza");
    expect(pedida).toMatchObject({
      tipo: TIPO_AUTORIZACION_DESCUENTO,
      importe: 20,
      origen: { id: "sdd-1", ruta: "/ventas/descuentos?id=sdd-1" },
    });
    expect(pedida.pasos).toHaveLength(1);
  });

  it("crédito con días de crédito, contado sin ellos", () => {
    expect(tipoDeVentaDeCliente({ diasCredito: 30 })).toBe("CREDITO");
    expect(tipoDeVentaDeCliente({ diasCredito: 0 })).toBe("CONTADO");
  });
});
