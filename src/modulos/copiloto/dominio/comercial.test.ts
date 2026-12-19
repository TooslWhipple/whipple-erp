import { describe, expect, it } from "vitest";

import { ID_CLIENTE_PUBLICO_EN_GENERAL } from "@/modulos/catalogos";
import {
  DIAS_COTIZACION_POR_VENCER,
  DIAS_ENTREGA_ATRASADA_MAXIMO,
  DIAS_ENTREGA_PROXIMA,
} from "@/modulos/ventas";
import { sumarDias } from "@/nucleo/fechas";

import {
  clienteMencionado,
  cotizacionesPorVencer,
  entregasProximas,
  siguienteVisita,
  vendedorQueNecesitaAyuda,
} from "./comercial";
import { HOY, cliente, cotizacion, parada, pedido, rutaDeVisitas } from "./fixtures";

const VENDEDOR = "usr-010";

describe("siguiente visita", () => {
  const paradas = [parada(3), parada(1, { estado: "VISITADA" }), parada(2)];

  it("es la primera parada pendiente por su orden", () => {
    const visita = siguienteVisita([rutaDeVisitas({ paradas })], VENDEDOR, HOY);
    expect(visita?.parada.orden).toBe(2);
  });

  it("no cuenta una ruta de reparto, cancelada, de otro día ni de otro vendedor", () => {
    const ajenas = [
      rutaDeVisitas({ paradas, tipo: "REPARTO" }),
      rutaDeVisitas({ paradas, estado: "CANCELADA" }),
      rutaDeVisitas({ paradas, fecha: sumarDias(HOY, 1) }),
      rutaDeVisitas({ paradas, operadorId: "usr-011" }),
    ];
    expect(siguienteVisita(ajenas, VENDEDOR, HOY)).toBeUndefined();
  });

  it("con todas las paradas resueltas no hay siguiente", () => {
    const resuelta = rutaDeVisitas({
      paradas: [parada(1, { estado: "VISITADA" }), parada(2, { estado: "OMITIDA" })],
    });
    expect(siguienteVisita([resuelta], VENDEDOR, HOY)).toBeUndefined();
  });
});

describe("entregas próximas", () => {
  const conEntrega = (dias: number, parcial = {}) =>
    pedido({ id: `d${dias}`, fechaEntrega: sumarDias(HOY, dias), ...parcial });

  it("trae de la atrasada hasta el tope a la próxima, con su atraso", () => {
    const entregas = entregasProximas(
      [
        conEntrega(DIAS_ENTREGA_PROXIMA + 1),
        conEntrega(DIAS_ENTREGA_PROXIMA),
        conEntrega(0),
        conEntrega(-3),
        conEntrega(-DIAS_ENTREGA_ATRASADA_MAXIMO),
        conEntrega(-(DIAS_ENTREGA_ATRASADA_MAXIMO + 1)),
      ],
      VENDEDOR,
      HOY,
    );
    expect(entregas.map((e) => [e.pedido.id, e.atraso])).toEqual([
      [`d${-DIAS_ENTREGA_ATRASADA_MAXIMO}`, DIAS_ENTREGA_ATRASADA_MAXIMO],
      ["d-3", 3],
      ["d0", 0],
      [`d${DIAS_ENTREGA_PROXIMA}`, 0],
    ]);
  });

  it("no trae las de otro vendedor, las cerradas ni las que no tienen fecha", () => {
    expect(
      entregasProximas(
        [
          conEntrega(0, { vendedorId: "usr-011" }),
          conEntrega(0, { estado: "FACTURADO" }),
          pedido({ fechaEntrega: undefined }),
        ],
        VENDEDOR,
        HOY,
      ),
    ).toEqual([]);
  });
});

describe("cotizaciones por vencer", () => {
  it("usa el umbral de la alerta de ventas y solo las enviadas y vigentes del vendedor", () => {
    const vence = (id: string, dias: number, parcial = {}) =>
      cotizacion({ id, vigencia: sumarDias(HOY, dias), ...parcial });
    expect(
      cotizacionesPorVencer(
        [
          vence("limite", DIAS_COTIZACION_POR_VENCER),
          vence("lejana", DIAS_COTIZACION_POR_VENCER + 1),
          vence("hoy", 0),
          vence("vencida", -1),
          vence("borrador", 0, { estado: "BORRADOR" }),
          vence("ajena", 0, { vendedorId: "usr-011" }),
        ],
        VENDEDOR,
        HOY,
      ).map((c) => c.id),
    ).toEqual(["hoy", "limite"]);
  });
});

describe("cliente mencionado", () => {
  const CLIENTES = [
    cliente("agro", "Agroindustrias San Rafael, S.P.R. de R.L."),
    cliente("valle", "Grupo Industrial Valle Oriente, S.A. de C.V."),
    cliente("fundidora", "Grupo Restaurantero Fundidora, S.A. de C.V."),
    cliente(ID_CLIENTE_PUBLICO_EN_GENERAL, "Público en general"),
  ];
  const idDe = (pregunta: string) => clienteMencionado(pregunta, CLIENTES)?.id;

  it("lo encuentra por una palabra larga que solo él lleva, sin importar acentos", () => {
    expect(idDe("¿cómo va Agroindustrias?")).toBe("agro");
    expect(idDe("dime de FUNDIDORA")).toBe("fundidora");
  });

  it("lo encuentra por su nombre completo aunque otro comparta palabras", () => {
    expect(idDe("crédito de Grupo Industrial Valle Oriente, S.A. de C.V.")).toBe("valle");
  });

  it("no adivina con palabras cortas, compartidas ni con el cliente de mostrador", () => {
    expect(idDe("¿y la casa?")).toBeUndefined();
    expect(idDe("¿cómo va el grupo?")).toBeUndefined();
    expect(idDe("¿cuánto debe público en general?")).toBeUndefined();
  });

  it("si nombra a dos, gana el nombre más largo", () => {
    expect(idDe("Agroindustrias o Fundidora")).toBe("fundidora");
  });
});

describe("vendedor que necesita ayuda", () => {
  it("es el de peor ritmo; sin meta no compite y el empate es por nombre", () => {
    expect(
      vendedorQueNecesitaAyuda([
        { nombre: "Ana", ritmo: -0.2 },
        { nombre: "Beto", ritmo: -0.4 },
        { nombre: "Carla", ritmo: null },
      ])?.nombre,
    ).toBe("Beto");
    expect(
      vendedorQueNecesitaAyuda([
        { nombre: "Zoe", ritmo: -0.1 },
        { nombre: "Ana", ritmo: -0.1 },
      ])?.nombre,
    ).toBe("Ana");
    expect(vendedorQueNecesitaAyuda([{ nombre: "Carla", ritmo: null }])).toBeUndefined();
  });
});
