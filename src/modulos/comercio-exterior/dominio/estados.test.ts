import { describe, expect, it } from "vitest";

import {
  ESTADOS_DE_EMBARQUE,
  ETAPA_DE_PEDIDO_POR_ESTADO,
  ETIQUETA_ESTADO_EMBARQUE,
  TONO_ESTADO_EMBARQUE,
  avanceDe,
  esActivo,
  siguienteEstado,
  transicionValida,
} from "./estados";

describe("ciclo de estados del embarque", () => {
  it("avanza en el orden de la captura", () => {
    expect(ESTADOS_DE_EMBARQUE.map((e) => ETIQUETA_ESTADO_EMBARQUE[e])).toEqual([
      "Fabricación",
      "Puerto origen",
      "En tránsito",
      "En aduana",
      "Terrestre",
      "Entregado",
      "Cerrado",
    ]);
    for (let i = 0; i < ESTADOS_DE_EMBARQUE.length - 1; i++) {
      expect(siguienteEstado(ESTADOS_DE_EMBARQUE[i])).toBe(ESTADOS_DE_EMBARQUE[i + 1]);
      expect(transicionValida(ESTADOS_DE_EMBARQUE[i], ESTADOS_DE_EMBARQUE[i + 1])).toBe(
        true,
      );
    }
  });

  it("saltarse un estado o retroceder no es válido, y cerrado no tiene siguiente", () => {
    expect(transicionValida("EN_TRANSITO", "TERRESTRE")).toBe(false);
    expect(transicionValida("EN_ADUANA", "EN_TRANSITO")).toBe(false);
    expect(transicionValida("EN_ADUANA", "EN_ADUANA")).toBe(false);
    expect(siguienteEstado("CERRADO")).toBeUndefined();
  });

  it("entregado y cerrado no son activos; los demás sí", () => {
    expect(ESTADOS_DE_EMBARQUE.filter(esActivo)).toEqual([
      "FABRICACION",
      "PUERTO_ORIGEN",
      "EN_TRANSITO",
      "EN_ADUANA",
      "TERRESTRE",
    ]);
  });

  it("solo en aduana y entregado avisan al pedido", () => {
    expect(ETAPA_DE_PEDIDO_POR_ESTADO).toEqual({
      EN_ADUANA: "ADUANA",
      ENTREGADO: "ENTREGADO",
    });
  });

  it("el avance crece con el estado y llega al total al entregar", () => {
    const avances = ESTADOS_DE_EMBARQUE.map(avanceDe);
    for (let i = 1; i < avances.length; i++) {
      expect(avances[i]).toBeGreaterThanOrEqual(avances[i - 1]);
    }
    expect(avanceDe("EN_TRANSITO")).toBeGreaterThan(avanceDe("PUERTO_ORIGEN"));
    expect(avanceDe("ENTREGADO")).toBe(1);
    expect(avanceDe("FABRICACION")).toBeGreaterThan(0);
  });

  it("los tonos siguen la captura: entregado verde, aduana ámbar y cerrado neutro", () => {
    expect(TONO_ESTADO_EMBARQUE.ENTREGADO).toBe("verde");
    expect(TONO_ESTADO_EMBARQUE.EN_ADUANA).toBe("ambar");
    expect(TONO_ESTADO_EMBARQUE.CERRADO).toBe("neutro");
    expect(TONO_ESTADO_EMBARQUE.EN_TRANSITO).toBe("azul");
  });
});
