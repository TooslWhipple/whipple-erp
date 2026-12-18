import { describe, expect, it, vi } from "vitest";

import { sinDato, type Intencion } from "../dominio/motor";
import { agregarTurno, respuestaA } from "./turnos";

const INTENCIONES: readonly Intencion<string>[] = [
  {
    id: "pedidos",
    pregunta: "¿Qué pedidos tengo?",
    grupo: "Pedidos",
    claves: ["pedido"],
    responder: (contexto) => sinDato("Pedidos", contexto),
  },
  {
    id: "embarques",
    pregunta: "¿Qué embarques vienen?",
    grupo: "Embarques",
    claves: ["embarque"],
    responder: (contexto) => sinDato("Embarques", contexto),
  },
];

describe("respuestaA", () => {
  it("lo que contesta responderLibre no pasa por emparejar", () => {
    const responder = vi.fn(INTENCIONES[0].responder);
    const respuesta = respuestaA(
      "los pedidos de Agroindustrias",
      [{ ...INTENCIONES[0], responder }],
      "hoy",
      () => sinDato("Agroindustrias", "Su crédito"),
    );
    expect(respuesta.titulo).toBe("Agroindustrias");
    expect(responder).not.toHaveBeenCalled();
  });

  it("si responderLibre no contesta, responde la intención con el contexto", () => {
    expect(respuestaA("mis pedidos", INTENCIONES, "hoy", () => undefined)).toEqual(
      sinDato("Pedidos", "hoy"),
    );
    expect(respuestaA("mis embarques", INTENCIONES, "hoy").titulo).toBe("Embarques");
  });

  it("sin coincidencia lista los temas", () => {
    expect(respuestaA("hola", INTENCIONES, "hoy").resumen).toBe(
      "No entendí la pregunta. Puedo ayudarte con: Pedidos, Embarques.",
    );
  });
});

describe("agregarTurno", () => {
  it("agrega los turnos en orden, sin tocar los anteriores", () => {
    const uno = agregarTurno([], "a", sinDato("A", ""));
    const dos = agregarTurno(uno, "b", sinDato("B", ""));
    expect(uno).toHaveLength(1);
    expect(dos.map((t) => [t.id, t.pregunta, t.respuesta.titulo])).toEqual([
      [1, "a", "A"],
      [2, "b", "B"],
    ]);
  });
});
