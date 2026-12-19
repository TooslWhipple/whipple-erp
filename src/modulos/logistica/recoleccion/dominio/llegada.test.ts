import { describe, expect, it } from "vitest";

import type { Coordenadas } from "@/nucleo/geo";

import { BASE_PRUEBA, puntoAlNorte } from "../../dominio/fixtures";
import { horariosDeRuta, ordenarParadas } from "../../dominio/rutas";
import { crearServicio } from "./fixtures";
import { llegadasDeRuta } from "./llegada";
import type { ServicioDeRecoleccion } from "./tipos";

const RUTA = { id: "rut-1", salida: "08:30" };

/** Kilómetros al norte de la base de cada servicio de prueba. */
const KM: Readonly<Record<string, number>> = {
  lejos: 60,
  medio: 30,
  cerca: 15,
  otra: 5,
  cancelado: 1,
};

const coordenadasDe = (s: ServicioDeRecoleccion): Coordenadas =>
  puntoAlNorte(s.id, KM[s.id]).coordenadas;

const enRuta = (id: string, parcial: Partial<ServicioDeRecoleccion> = {}) =>
  crearServicio({ id, rutaId: RUTA.id, estado: "ASIGNADO", ...parcial });

describe("llegadasDeRuta", () => {
  const tres = [enRuta("lejos"), enRuta("cerca"), enRuta("medio")];

  it("ordena por cercanía y da las mismas horas que horariosDeRuta con la salida de la ruta", () => {
    const llegadas = llegadasDeRuta(tres, RUTA, BASE_PRUEBA, coordenadasDe);
    const puntos = ordenarParadas(
      BASE_PRUEBA,
      tres.map((s) => ({ id: s.id, coordenadas: coordenadasDe(s) })),
    );
    const horas = horariosDeRuta(RUTA.salida, BASE_PRUEBA, puntos);
    expect(puntos.map((p) => p.id)).toEqual(["cerca", "medio", "lejos"]);
    expect(llegadas.get("cerca")).toEqual({ orden: 1, hora: horas[0] });
    expect(llegadas.get("medio")).toEqual({ orden: 2, hora: horas[1] });
    expect(llegadas.get("lejos")).toEqual({ orden: 3, hora: horas[2] });
  });

  it("un servicio de otra ruta o cancelado no mueve la hora de los demás", () => {
    const base = llegadasDeRuta(tres, RUTA, BASE_PRUEBA, coordenadasDe);
    const conOtros = llegadasDeRuta(
      [
        ...tres,
        enRuta("otra", { rutaId: "rut-2" }),
        enRuta("cancelado", { estado: "CANCELADO" }),
        crearServicio({ id: "sin-ruta" }),
      ],
      RUTA,
      BASE_PRUEBA,
      coordenadasDe,
    );
    expect(conOtros).toEqual(base);
    expect(conOtros.has("otra")).toBe(false);
    expect(conOtros.has("cancelado")).toBe(false);
  });

  it("con un solo servicio la hora es la de horariosDeRuta con un punto", () => {
    const solo = enRuta("medio");
    const [hora] = horariosDeRuta(RUTA.salida, BASE_PRUEBA, [puntoAlNorte("medio", 30)]);
    expect(llegadasDeRuta([solo], RUTA, BASE_PRUEBA, coordenadasDe).get("medio")).toEqual(
      {
        orden: 1,
        hora,
      },
    );
  });
});
