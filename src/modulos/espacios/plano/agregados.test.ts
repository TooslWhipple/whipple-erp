import { describe, expect, it } from "vitest";

import {
  apartado,
  contratoDeOficina,
  espacio,
  PISO_DE_PRUEBA,
  reserva,
} from "../dominio/fixtures";
import {
  espaciosDelLink,
  espaciosDelPlano,
  linkDelPlano,
  planoDelPiso,
} from "./agregados";

const HOY = "2026-12-07";
const AHORA = "2026-12-07T11:00:00-06:00";

const LIBRE = espacio({ id: "esp-libre", lugarId: "l1" });
const APARTADA = espacio({ id: "esp-apartada", lugarId: "l2" });
const SALA = espacio({ id: "esp-0010", lugarId: "l3", tipo: "SALA_DE_JUNTAS" });
const BORRADOR = espacio({ id: "esp-borrador", lugarId: "l1", estado: "BORRADOR" });
const OCULTA = espacio({
  id: "esp-oculta",
  lugarId: "l2",
  publicacion: {
    enDisponibilidad: false,
    enLinkProspectos: true,
    reservableEnApp: false,
  },
});
const OTRO_PISO = espacio({ id: "esp-otro", pisoId: "otro" });

describe("plano del piso", () => {
  const plano = planoDelPiso({
    piso: PISO_DE_PRUEBA,
    espacios: [LIBRE, APARTADA, SALA, BORRADOR, OCULTA, OTRO_PISO],
    contratos: [contratoDeOficina({ espacioId: "esp-otro" })],
    apartados: [apartado({ espacioId: "esp-apartada" })],
    reservas: [reserva({ horaInicio: 10, horaFin: 13 })],
    hoy: HOY,
    ahora: AHORA,
  });

  it("solo dibuja los espacios publicados y visibles del piso", () => {
    expect(
      espaciosDelPlano([LIBRE, BORRADOR, OCULTA, OTRO_PISO], PISO_DE_PRUEBA.id),
    ).toEqual([LIBRE]);
    expect(plano.lugares.map((l) => l.espacio.id)).toEqual([
      "esp-libre",
      "esp-apartada",
      "esp-0010",
    ]);
  });

  it("da el estado de cada uno y el texto de franja de la sala", () => {
    expect(plano.lugares.map((l) => l.estado)).toEqual([
      "LIBRE",
      "APARTADA",
      "OCUPADA_AHORA",
    ]);
    const sala = plano.lugares.find((l) => l.tipo === "SALA");
    expect(sala?.tipo === "SALA" ? sala.franjas : "").toBe(
      "Libre 08:00–10:00 y 13:00–20:00",
    );
  });

  it("el resumen cuadra con lo dibujado", () => {
    expect(plano.resumen).toEqual({ libres: 1, apartadas: 1, rentadas: 0, salas: 1 });
    const { libres, apartadas, rentadas, salas } = plano.resumen;
    expect(libres + apartadas + rentadas + salas).toBe(plano.lugares.length);
  });

  it("una oficina con contrato por empezar se pinta rentada", () => {
    const porEmpezar = planoDelPiso({
      piso: PISO_DE_PRUEBA,
      espacios: [LIBRE],
      contratos: [contratoDeOficina({ espacioId: "esp-libre", inicio: "2027-02-01" })],
      apartados: [],
      reservas: [],
      hoy: HOY,
      ahora: AHORA,
    });
    expect(porEmpezar.lugares[0].estado).toBe("RENTADA");
  });

  it("el lienzo abarca todos los lugares con su margen", () => {
    expect([plano.ancho, plano.alto]).toEqual([336, 96]);
  });
});

describe("compartir plano", () => {
  it("el link lleva los publicados de la sede con su casilla", () => {
    const sinLink = espacio({
      id: "sin-link",
      publicacion: {
        enDisponibilidad: true,
        enLinkProspectos: false,
        reservableEnApp: false,
      },
    });
    expect(
      espaciosDelLink(
        [LIBRE, BORRADOR, sinLink, espacio({ id: "x", sedeId: "otra" })],
        "sed-0001",
      ).map((e) => e.id),
    ).toEqual(["esp-libre"]);
    expect(linkDelPlano({ id: "sed-0001" })).toBe(
      "https://espacios.grupodemo.mx/disponibilidad/sed-0001",
    );
  });
});
