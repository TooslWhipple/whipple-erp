import { describe, expect, it } from "vitest";

import { TONO_NIVEL_COBERTURA, claveDeTransito } from "@/modulos/inventario";
import type { Pedido } from "@/modulos/ventas";

import {
  contenedoresEnCamino,
  pedidosDetenidos,
  productosBajoObjetivo,
  sugerenciaDeCompra,
  type EntradaDeDetencion,
} from "./abasto";
import { HOY, autorizacion, cobertura, embarque, partida, pedido } from "./fixtures";

describe("productos bajo el objetivo de cobertura", () => {
  it("trae la fracción del objetivo y el tono de su nivel, del de menos días al de más", () => {
    const bajo = productosBajoObjetivo([
      cobertura({ productoId: "b", dias: 21.3, nivel: "VIGILAR" }),
      cobertura({ productoId: "a", dias: 7.8, nivel: "REPONER" }),
    ]);
    expect(bajo.map((p) => p.cobertura.productoId)).toEqual(["a", "b"]);
    expect(bajo[0].fraccion).toBeCloseTo(0.26);
    expect(bajo[0].tono).toBe(TONO_NIVEL_COBERTURA.REPONER);
    expect(bajo[1].fraccion).toBeCloseTo(0.71);
    expect(bajo[1].tono).toBe(TONO_NIVEL_COBERTURA.VIGILAR);
  });

  it("una cobertura sana o sin consumo no sale", () => {
    expect(
      productosBajoObjetivo([
        cobertura({ dias: 40, nivel: "SANA" }),
        cobertura({ dias: null, nivel: "SIN_CONSUMO" }),
      ]),
    ).toEqual([]);
  });

  it("la sugerencia suma las piezas y cuenta cada producto una vez", () => {
    const dos = [
      cobertura({ productoId: "a", sugerida: 40 }),
      cobertura({ productoId: "b", sugerida: 60 }),
    ];
    expect(sugerenciaDeCompra(productosBajoObjetivo(dos))).toEqual({
      productos: 2,
      piezas: 100,
    });
    expect(
      sugerenciaDeCompra(
        productosBajoObjetivo([
          ...dos,
          cobertura({ productoId: "a", sucursalId: "suc-002", sugerida: 5 }),
        ]),
      ),
    ).toEqual({ productos: 2, piezas: 105 });
  });
});

describe("contenedores en camino", () => {
  it("marca el retraso solo con la ETA vencida y pone los retrasados primero", () => {
    const enCamino = contenedoresEnCamino(
      [
        embarque({ id: "a-tiempo" }),
        embarque({
          id: "aduana",
          estado: "EN_ADUANA",
          eta: "2026-11-20",
          estadoDesde: "2026-11-20",
        }),
        embarque({ id: "tarde", eta: "2026-12-04" }),
        embarque({ id: "entregado", estado: "ENTREGADO", eta: "2026-11-01" }),
      ],
      HOY,
    );
    expect(enCamino.map((e) => [e.embarque.id, e.retraso])).toEqual([
      ["tarde", 3],
      ["aduana", undefined],
      ["a-tiempo", undefined],
    ]);
  });
});

describe("pedidos detenidos", () => {
  const VENCIDA = "2026-12-01";
  const CON_EXISTENCIA = new Map([[claveDeTransito("suc-001", "prod-0001"), 100]]);

  function entrada(
    pedidos: readonly Pedido[],
    parcial: Partial<EntradaDeDetencion> = {},
  ): EntradaDeDetencion {
    return {
      pedidos,
      autorizaciones: [],
      semaforos: new Map([["cli-0001", "AL_CORRIENTE"]]),
      existencias: CON_EXISTENCIA,
      inventariables: new Set(["prod-0001"]),
      ...parcial,
    };
  }
  const motivos = (datos: EntradaDeDetencion) =>
    pedidosDetenidos(datos, HOY).detenidos.map((d) => d.motivo);

  it("la autorización pendiente gana al crédito y al vencimiento", () => {
    const rebasada = new Map([["cli-0001", "REBASADA"]] as const);
    const vencido = pedido({ fechaEntrega: VENCIDA });
    expect(
      motivos(
        entrada([vencido], { autorizaciones: [autorizacion()], semaforos: rebasada }),
      ),
    ).toEqual(["Autorización pendiente"]);
    expect(motivos(entrada([vencido], { semaforos: rebasada }))).toEqual(["Crédito"]);
  });

  it("también cuenta la autorización pendiente de su cotización, no una ya resuelta", () => {
    const vencido = pedido({ fechaEntrega: VENCIDA, cotizacionId: "cot-0001" });
    const origen = { id: "cot-0001", ruta: "/ventas/cotizaciones", etiqueta: "COT" };
    expect(
      motivos(entrada([vencido], { autorizaciones: [autorizacion({ origen })] })),
    ).toEqual(["Autorización pendiente"]);
    expect(
      motivos(
        entrada([vencido], {
          autorizaciones: [autorizacion({ origen, estado: "AUTORIZADA" })],
        }),
      ),
    ).toEqual(["Entrega vencida"]);
  });

  it("a tiempo, con crédito al corriente y sin existencia: falta de inventario", () => {
    const pocas = new Map([[claveDeTransito("suc-001", "prod-0001"), 4]]);
    expect(motivos(entrada([pedido()], { existencias: pocas }))).toEqual([
      "Falta de inventario",
    ]);
  });

  it("un producto inventariable sin fila de existencia cuenta como cero", () => {
    expect(motivos(entrada([pedido()], { existencias: new Map() }))).toEqual([
      "Falta de inventario",
    ]);
  });

  it("vencido, al corriente y con existencia: entrega vencida", () => {
    expect(motivos(entrada([pedido({ fechaEntrega: VENCIDA })]))).toEqual([
      "Entrega vencida",
    ]);
  });

  it("a tiempo y con existencia no está detenido aunque espere una autorización", () => {
    expect(motivos(entrada([pedido()], { autorizaciones: [autorizacion()] }))).toEqual(
      [],
    );
  });

  it("con autorizaciones o crédito apagados, pasa al siguiente motivo", () => {
    const vencido = pedido({ fechaEntrega: VENCIDA });
    const conVencido = new Map([["cli-0001", "CON_VENCIDO"]] as const);
    expect(
      motivos(entrada([vencido], { autorizaciones: undefined, semaforos: conVencido })),
    ).toEqual(["Crédito"]);
    expect(
      motivos(entrada([vencido], { autorizaciones: undefined, semaforos: undefined })),
    ).toEqual(["Entrega vencida"]);
  });

  it("una partida sin producto o de un servicio no lo detiene", () => {
    const deServicio = pedido({
      partidas: [
        partida({ productoId: undefined, cantidad: 999 }),
        partida({ productoId: "servicio", cantidad: 999 }),
      ],
    });
    expect(motivos(entrada([deServicio]))).toEqual([]);
  });

  it("un pedido facturado o cancelado no sale", () => {
    expect(
      motivos(
        entrada([
          pedido({ fechaEntrega: VENCIDA, estado: "FACTURADO" }),
          pedido({ fechaEntrega: VENCIDA, estado: "CANCELADO" }),
        ]),
      ),
    ).toEqual([]);
  });

  it("cuenta por motivo, en su orden, y la suma es el total", () => {
    const { detenidos, porMotivo } = pedidosDetenidos(
      entrada([
        pedido({ id: "p1", fechaEntrega: VENCIDA }),
        pedido({ id: "p2", partidas: [partida({ cantidad: 500 })] }),
        pedido({ id: "p3", fechaEntrega: VENCIDA }),
      ]),
      HOY,
    );
    expect(porMotivo).toEqual([
      { motivo: "Falta de inventario", cuantos: 1 },
      { motivo: "Entrega vencida", cuantos: 2 },
    ]);
    expect(detenidos.map((d) => d.pedido.id)).toEqual(["p2", "p1", "p3"]);
  });
});
