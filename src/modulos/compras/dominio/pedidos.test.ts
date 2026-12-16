import { describe, expect, it } from "vitest";

import { ErrorDeNegocio } from "@/nucleo/tipos";

import { unaOrden, unSeguimiento } from "./fixtures-abasto";
import {
  ETAPAS_DE_PEDIDO,
  aplicarAviso,
  cambiarFechaComprometida,
  etapaEfectiva,
  etiquetaDeEtapa,
  leerAvisosSimulados,
  pedidosAbiertos,
  piezasEnBackorder,
  resumenDeLectura,
  retrasoEnDias,
  seguimientoDe,
} from "./pedidos";
import type { OrdenCompra } from "./tipos";

const HOY = "2026-12-07";
const MOMENTO = "2026-12-07T10:00:00-06:00";

function conRecibido(recibida: number, cambios: Partial<OrdenCompra> = {}): OrdenCompra {
  const base = unaOrden(cambios);
  return {
    ...base,
    partidas: base.partidas.map((p) => ({ ...p, cantidadRecibida: recibida })),
  };
}

describe("backorder", () => {
  it("una orden de 10 piezas con 4 recibidas da 1 partida y 6 piezas; una recibida completa da cero", () => {
    expect(piezasEnBackorder([conRecibido(4)])).toEqual({ partidas: 1, piezas: 6 });
    expect(piezasEnBackorder([conRecibido(10)])).toEqual({ partidas: 0, piezas: 0 });
  });

  it("las canceladas no cuentan como pedidos abiertos", () => {
    const cancelada = unaOrden({ id: "ord-2", cancelada: true });
    expect(pedidosAbiertos([unaOrden(), cancelada]).map((o) => o.id)).toEqual(["ord-1"]);
    expect(piezasEnBackorder([cancelada])).toEqual({ partidas: 0, piezas: 0 });
  });
});

describe("etapa y retraso", () => {
  it("con la orden recibida la etapa efectiva es ENTREGADO aunque lo guardado diga EN_TRANSITO", () => {
    expect(etapaEfectiva(unSeguimiento(), conRecibido(10))).toBe("ENTREGADO");
    expect(etapaEfectiva(unSeguimiento(), unaOrden())).toBe("EN_TRANSITO");
  });

  it("un pedido abierto con ETA 5 días después de la comprometida da retraso 5", () => {
    const seguimiento = unSeguimiento({
      fechaComprometida: "2026-12-10",
      eta: "2026-12-15",
    });
    expect(retrasoEnDias(seguimiento, unaOrden(), HOY)).toBe(5);
  });

  it("uno abierto con la ETA ya pasada cuenta los días hasta hoy; recibido da 0", () => {
    const seguimiento = unSeguimiento({
      fechaComprometida: "2026-12-01",
      eta: "2026-12-03",
    });
    expect(retrasoEnDias(seguimiento, unaOrden(), HOY)).toBe(6);
    expect(retrasoEnDias(seguimiento, conRecibido(10), HOY)).toBe(0);
  });

  it("sin pasar la comprometida no hay retraso", () => {
    expect(retrasoEnDias(unSeguimiento(), unaOrden(), HOY)).toBe(0);
  });

  it("una orden sin seguimiento recibe uno por omisión con comprometida a 14 días", () => {
    const sinEntrega = unaOrden({ fechaEntrega: undefined, fecha: "2026-12-01" });
    expect(seguimientoDe(sinEntrega, [])).toEqual({
      ordenId: "ord-1",
      etapa: "CONFIRMADO",
      eta: "2026-12-15",
      fechaComprometida: "2026-12-15",
      fuente: "MANUAL",
      bitacora: [],
    });
    expect(seguimientoDe(unaOrden(), []).fechaComprometida).toBe("2026-12-10");
    const guardado = unSeguimiento();
    expect(seguimientoDe(unaOrden(), [guardado])).toBe(guardado);
  });

  it("un aviso ENTREGADO sobre una orden abierta se rotula «Entregado, por recibir»", () => {
    const entregado = unSeguimiento({ etapa: "ENTREGADO" });
    expect(etiquetaDeEtapa(entregado, unaOrden())).toBe("Entregado, por recibir");
    expect(etiquetaDeEtapa(entregado, conRecibido(10))).toBe("Entregado");
    expect(etiquetaDeEtapa(unSeguimiento(), unaOrden())).toBe("En tránsito");
  });
});

describe("avisos", () => {
  it("una etapa menor a la actual no retrocede y la bitácora crece", () => {
    const avisado = aplicarAviso(
      unSeguimiento({ etapa: "ADUANA" }),
      {
        fuente: "MANUAL",
        texto: "El proveedor dice que apenas sale",
        etapa: "EN_PREPARACION",
      },
      MOMENTO,
      "usr-1",
    );
    expect(avisado.etapa).toBe("ADUANA");
    expect(avisado.bitacora).toHaveLength(1);
    expect(avisado.bitacora[0]).toMatchObject({ fuente: "MANUAL", usuarioId: "usr-1" });
  });

  it("mueve etapa y ETA pero nunca la fecha comprometida; la ETA no baja de la fecha del aviso", () => {
    const avisado = aplicarAviso(
      unSeguimiento(),
      {
        fuente: "API_PAQUETERIA",
        texto: "En aduana",
        etapa: "ADUANA",
        eta: "2026-12-01",
      },
      MOMENTO,
    );
    expect(avisado).toMatchObject({
      etapa: "ADUANA",
      eta: HOY,
      fechaComprometida: "2026-12-10",
      fuente: "API_PAQUETERIA",
    });
  });

  it("cambiar la fecha comprometida sin motivo se rechaza y con motivo queda en la bitácora", () => {
    expect(() =>
      cambiarFechaComprometida(unSeguimiento(), "2026-12-20", "  ", MOMENTO, "usr-1"),
    ).toThrow(ErrorDeNegocio);
    const cambiado = cambiarFechaComprometida(
      unSeguimiento(),
      "2026-12-20",
      "El cliente aceptó la nueva fecha",
      MOMENTO,
      "usr-1",
    );
    expect(cambiado.fechaComprometida).toBe("2026-12-20");
    expect(cambiado.bitacora.at(-1)?.texto).toContain("El cliente aceptó la nueva fecha");
  });
});

describe("lectura simulada", () => {
  const ordenes = Array.from({ length: 12 }, (_, i) =>
    unaOrden({ id: `ord-${i + 1}`, fechaEntrega: "2026-12-05" }),
  );
  const seguimientos = ordenes.map((o, i) =>
    unSeguimiento({
      id: `seg-${i + 1}`,
      ordenId: o.id,
      etapa: ETAPAS_DE_PEDIDO[i % 5],
      eta: "2026-12-05",
      fechaComprometida: "2026-12-05",
    }),
  );

  it("es determinista, deja intactas las fechas comprometidas y nunca pasa de EN_REPARTO", () => {
    const primera = leerAvisosSimulados(seguimientos, ordenes, HOY);
    expect(leerAvisosSimulados(seguimientos, ordenes, HOY)).toEqual(primera);
    expect(primera.actualizados.length).toBeGreaterThan(0);
    for (const leido of primera.actualizados) {
      expect(leido.fechaComprometida).toBe("2026-12-05");
      expect(leido.etapa).not.toBe("ENTREGADO");
      expect(leido.bitacora.at(-1)?.automatico).toBe(true);
    }
  });

  it("una segunda corrida el mismo día no vuelve a mover un seguimiento ya leído hoy", () => {
    const primera = leerAvisosSimulados(seguimientos, ordenes, HOY);
    const tras = seguimientos.map(
      (s) => primera.actualizados.find((a) => a.ordenId === s.ordenId) ?? s,
    );
    const segunda = leerAvisosSimulados(tras, ordenes, HOY);
    expect(segunda.actualizados).toEqual([]);
    expect(segunda.yaLeidos).toBe(primera.actualizados.length);
    expect(resumenDeLectura(segunda, ordenes, HOY)).toBe("Sin novedades");
    expect(resumenDeLectura(primera, ordenes, HOY)).toMatch(/pedidos? actualizados?/);
  });

  it("un aviso manual de hoy con fuente de correo no impide la lectura simulada", () => {
    const avisados = seguimientos.map((s) =>
      aplicarAviso(
        s,
        { fuente: "CORREO_PROVEEDOR", texto: "Aviso del proveedor" },
        MOMENTO,
      ),
    );
    const lectura = leerAvisosSimulados(avisados, ordenes, HOY);
    expect(lectura.yaLeidos).toBe(0);
    expect(lectura.actualizados.length).toBe(
      leerAvisosSimulados(seguimientos, ordenes, HOY).actualizados.length,
    );
  });

  it("no lee las órdenes recibidas ni las canceladas", () => {
    const cerradas = [conRecibido(10), unaOrden({ id: "ord-2", cancelada: true })];
    expect(leerAvisosSimulados([], cerradas, HOY).actualizados).toEqual([]);
  });
});
