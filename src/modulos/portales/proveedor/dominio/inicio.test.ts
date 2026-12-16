import { describe, expect, it } from "vitest";

import { importePorRecibir, piezasEnBackorder, seguimientoDe } from "@/modulos/compras";

import { facturasDeProveedor } from "./facturas";
import {
  OTRO_PROVEEDOR,
  PROVEEDOR,
  unaCuenta,
  unaOrden,
  unDano,
  unScorecard,
  unSeguimiento,
} from "./fixtures";
import {
  TOPE_COBROS_PROXIMOS,
  TOPE_DIAS_DE_ENTREGA,
  cobrosProximos,
  entregasProgramadas,
  resumenDelInicio,
  scorecardPropio,
} from "./inicio";
import { filaDePedido } from "./pedidos";

const HOY = "2026-12-07";

describe("inicio del portal", () => {
  it("un pedido atrasado sale primero en las entregas, con su marca", () => {
    const atrasada = unaOrden({ id: "ord-1", folio: "OC-1" });
    const proxima = unaOrden({ id: "ord-2", folio: "OC-2" });
    const pedidos = [
      filaDePedido(
        proxima,
        [],
        unSeguimiento({ ordenId: "ord-2", fechaComprometida: "2026-12-12" }),
        HOY,
      ),
      filaDePedido(
        atrasada,
        [],
        unSeguimiento({ fechaComprometida: "2026-12-01", eta: "2026-12-09" }),
        HOY,
      ),
    ];
    const entregas = entregasProgramadas(pedidos, HOY);
    expect(entregas.map((e) => [e.fecha, e.atrasada])).toEqual([
      ["2026-12-01", true],
      ["2026-12-12", false],
    ]);
    expect(entregas[0].pedidos[0]).toMatchObject({ folio: "OC-1", retraso: 8 });
  });

  it("las entregas no pasan de 5 días y dejan fuera los recibidos y los sin fecha", () => {
    const pedidos = Array.from({ length: 7 }, (_, i) =>
      filaDePedido(
        unaOrden({ id: `ord-${i}`, fechaEntrega: `2026-12-1${i}` }),
        [],
        undefined,
        HOY,
      ),
    );
    const recibido = filaDePedido(
      unaOrden({
        id: "ord-r",
        fechaEntrega: "2026-12-08",
        partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
      }),
      [],
      undefined,
      HOY,
    );
    const sinFecha = filaDePedido(
      unaOrden({ id: "ord-s", fechaEntrega: undefined }),
      [],
      undefined,
      HOY,
    );
    const entregas = entregasProgramadas([...pedidos, recibido, sinFecha], HOY);
    expect(entregas).toHaveLength(TOPE_DIAS_DE_ENTREGA);
    expect(entregas.every((e) => e.tipo === "ESTIMADA")).toBe(true);
    expect(entregas.flatMap((e) => e.pedidos.map((p) => p.id))).not.toContain("ord-r");
    expect(entregas.flatMap((e) => e.pedidos.map((p) => p.id))).not.toContain("ord-s");
  });

  it("una cuenta vencida sale primero en los cobros próximos, con tope de cinco", () => {
    const cuentas = [
      unaCuenta({ id: "cxp-1", folio: "FP-1", fechaVencimiento: "2026-12-20" }),
      unaCuenta({ id: "cxp-2", folio: "FP-2", fechaVencimiento: "2026-11-30" }),
      unaCuenta({ id: "cxp-3", folio: "FP-3", pagado: 1160, saldo: 0 }),
      ...Array.from({ length: 5 }, (_, i) =>
        unaCuenta({ id: `cxp-x${i}`, folio: `FP-X${i}`, fechaVencimiento: "2027-01-15" }),
      ),
    ];
    const cobros = cobrosProximos(facturasDeProveedor(cuentas, [], PROVEEDOR, HOY));
    expect(cobros[0]).toMatchObject({ id: "cxp-2", estado: "VENCIDA" });
    expect(cobros[1].id).toBe("cxp-1");
    expect(cobros).toHaveLength(TOPE_COBROS_PROXIMOS);
    expect(cobros.map((c) => c.id)).not.toContain("cxp-3");
  });

  it("las tarjetas de artículos y valor pendientes cuadran con piezasEnBackorder e importePorRecibir", () => {
    const ordenes = [
      unaOrden({ id: "ord-1" }),
      unaOrden({
        id: "ord-2",
        partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 4 }],
      }),
      unaOrden({ id: "ord-3", proveedorId: OTRO_PROVEEDOR }),
      unaOrden({ id: "ord-4", cancelada: true }),
    ];
    const propias = ordenes.filter((o) => o.proveedorId === PROVEEDOR);
    const facturas = facturasDeProveedor([unaCuenta()], [], PROVEEDOR, HOY);
    const resumen = resumenDelInicio(ordenes, facturas, [unDano()], PROVEEDOR);
    expect(resumen.articulosPendientes).toBe(piezasEnBackorder(propias).piezas);
    expect(resumen.valorPendiente).toBe(importePorRecibir(propias));
    expect(resumen).toMatchObject({
      articulosPendientes: 16,
      valorPendiente: 1600,
      cobrosPendientes: 1160,
      cargos: 300,
      totalACobrar: 860,
    });
  });

  it("sin daños conocidos no hay cargos y el total a cobrar es lo pendiente", () => {
    const facturas = facturasDeProveedor([unaCuenta()], [], PROVEEDOR, HOY);
    const resumen = resumenDelInicio([], facturas, undefined, PROVEEDOR);
    expect(resumen).not.toHaveProperty("cargos");
    expect(resumen.totalACobrar).toBe(1160);
  });

  it("el total a cobrar puede salir negativo si los cargos superan lo pendiente", () => {
    const resumen = resumenDelInicio([], [], [unDano()], PROVEEDOR);
    expect(resumen.totalACobrar).toBe(-300);
  });

  it("un scorecard con tasa de daños null sale como «Sin dato» y no como 0 %", () => {
    const vista = scorecardPropio([unScorecard({ tasaDeDanos: null })], PROVEEDOR);
    expect(vista?.tasaDeDanos).toBeNull();
    expect(vista?.textoTasaDeDanos).toBe("Sin dato");
    expect(vista?.textoTasaDeDanos).not.toContain("0");
  });

  it("el scorecard propio no lleva la clase ni el precio contra lista, y sin él no sale", () => {
    const vista = scorecardPropio(
      [unScorecard({ proveedorId: OTRO_PROVEEDOR, score: 40 }), unScorecard()],
      PROVEEDOR,
    );
    expect(vista?.score).toBe(85);
    expect(vista).not.toHaveProperty("clase");
    expect(vista).not.toHaveProperty("precioVsLista");
    expect(scorecardPropio([], PROVEEDOR)).toBeUndefined();
  });

  it("con la fecha de entrega de seguimientoDe la entrega es comprometida", () => {
    const orden = unaOrden();
    const [entrega] = entregasProgramadas(
      [filaDePedido(orden, [], seguimientoDe(orden, []), HOY)],
      HOY,
    );
    expect(entrega).toMatchObject({ fecha: "2026-12-10", tipo: "COMPROMETIDA" });
  });
});
