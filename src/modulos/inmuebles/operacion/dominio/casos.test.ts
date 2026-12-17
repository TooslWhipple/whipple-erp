import { describe, expect, it } from "vitest";

import type { CentroDeMantenimiento } from "@/modulos/mantenimiento";

import {
  META_PRIMERA_RESPUESTA_HORAS,
  categoriaDeCaso,
  errorDeTransicion,
  esCalificacionValida,
  esCentroDePlaza,
  estadoDeMeta,
  indicadoresDeCasos,
  puedeEscalar,
  transicionesDe,
} from "./casos";
import type { CasoDeServicio } from "./tipos";

const ABIERTO = "2026-12-10T08:00:00-06:00";

function enHoras(horas: number): string {
  return new Date(Date.parse(ABIERTO) + horas * 3_600_000).toISOString();
}

function caso(cambios: Partial<CasoDeServicio> = {}): CasoDeServicio {
  return {
    id: "cas-0001",
    sucursalId: "suc-001",
    creadoEn: ABIERTO,
    actualizadoEn: ABIERTO,
    folio: "CAS-2026-0001",
    plazaId: "plz-0001",
    localId: "loc-0001",
    clienteId: "cli-0001",
    tipo: "FUGA",
    prioridad: "MEDIA",
    canal: "TELEFONO",
    estatus: "RECIBIDO",
    descripcion: "Gotea el baño",
    abiertoEl: ABIERTO,
    bitacora: [],
    ...cambios,
  };
}

describe("metas de primera respuesta", () => {
  it("son de 4, 24 y 72 horas", () => {
    expect(META_PRIMERA_RESPUESTA_HORAS).toEqual({ ALTA: 4, MEDIA: 24, BAJA: 72 });
    for (const [prioridad, horas] of [
      ["ALTA", 4],
      ["MEDIA", 24],
      ["BAJA", 72],
    ] as const) {
      expect(estadoDeMeta(caso({ prioridad }), enHoras(horas))).toBe("POR_VENCER");
      expect(estadoDeMeta(caso({ prioridad }), enHoras(horas + 0.1))).toBe(
        "FUERA_DE_TIEMPO",
      );
    }
  });

  it("está por vencer con menos de 25% de la meta por consumir", () => {
    expect(estadoDeMeta(caso(), enHoras(18))).toBe("EN_TIEMPO");
    expect(estadoDeMeta(caso(), enHoras(18.5))).toBe("POR_VENCER");
  });

  it("con respuesta queda en tiempo si tardó hasta la meta", () => {
    expect(estadoDeMeta(caso({ primeraRespuestaEl: enHoras(24) }), enHoras(200))).toBe(
      "EN_TIEMPO",
    );
    expect(estadoDeMeta(caso({ primeraRespuestaEl: enHoras(25) }), enHoras(26))).toBe(
      "FUERA_DE_TIEMPO",
    );
  });
});

describe("ciclo del caso", () => {
  it("es lineal y no se reabre", () => {
    expect(transicionesDe("RECIBIDO")).toEqual(["EN_ATENCION"]);
    expect(transicionesDe("EN_ATENCION")).toEqual(["RESUELTO"]);
    expect(transicionesDe("RESUELTO")).toEqual(["CERRADO"]);
    expect(transicionesDe("CERRADO")).toEqual([]);
    expect(errorDeTransicion(caso({ estatus: "CERRADO" }), "EN_ATENCION")).toMatch(
      /no puede pasar/,
    );
  });

  it("no se cierra sin una calificación entera de 1 a 5", () => {
    const resuelto = caso({ estatus: "RESUELTO" });
    expect(errorDeTransicion(resuelto, "CERRADO")).toMatch(/calificación/);
    expect(errorDeTransicion(resuelto, "CERRADO", 0)).toMatch(/calificación/);
    expect(errorDeTransicion(resuelto, "CERRADO", 3.5)).toMatch(/calificación/);
    expect(errorDeTransicion(resuelto, "CERRADO", 4)).toBeUndefined();
    expect(esCalificacionValida(5)).toBe(true);
    expect(esCalificacionValida(6)).toBe(false);
  });
});

describe("escalar a mantenimiento", () => {
  it("solo una falla, fuga o daño sin cerrar y sin orden", () => {
    expect(puedeEscalar(caso())).toBe(true);
    expect(puedeEscalar(caso({ tipo: "CONSULTA" }))).toBe(false);
    expect(puedeEscalar(caso({ tipo: "ACLARACION_FACTURA" }))).toBe(false);
    expect(puedeEscalar(caso({ ordenId: "ord-0001" }))).toBe(false);
    expect(puedeEscalar(caso({ estatus: "CERRADO" }))).toBe(false);
  });

  it("la categoría sale del tipo", () => {
    expect(categoriaDeCaso("FUGA")).toBe("PLOMERIA");
    expect(categoriaDeCaso("FALLA")).toBe("ELECTRICA");
    expect(categoriaDeCaso("DANO")).toBe("PINTURA");
    expect(categoriaDeCaso("OTRO")).toBeUndefined();
  });
});

describe("indicadoresDeCasos", () => {
  it("cuenta abiertos y fuera de tiempo del momento y lo demás de 30 días", () => {
    const ahora = enHoras(48);
    const indicadores = indicadoresDeCasos(
      [
        caso({ id: "a" }),
        caso({ id: "b", estatus: "EN_ATENCION", primeraRespuestaEl: enHoras(2) }),
        caso({
          id: "c",
          estatus: "CERRADO",
          primeraRespuestaEl: enHoras(30),
          calificacion: 4,
        }),
        caso({ id: "d", prioridad: "BAJA" }),
        caso({
          id: "viejo",
          estatus: "CERRADO",
          abiertoEl: enHoras(-24 * 40),
          primeraRespuestaEl: enHoras(-24 * 40 + 1),
          calificacion: 1,
        }),
      ],
      ahora,
    );
    expect(indicadores).toEqual({
      abiertos: 3,
      fueraDeTiempo: 1,
      recibidos: 4,
      enTiempo: 1 / 3,
      horasPrimeraRespuesta: 16,
      calificacionPromedio: 4,
    });
  });
});

describe("esCentroDePlaza", () => {
  it("solo el centro INMUEBLE que referencia a la plaza", () => {
    const referencia: NonNullable<CentroDeMantenimiento["referencia"]> = {
      modulo: "inmuebles",
      id: "plz-1",
    };
    expect(esCentroDePlaza({ tipo: "INMUEBLE", referencia }, "plz-1")).toBe(true);
    expect(esCentroDePlaza({ tipo: "INMUEBLE", referencia }, "plz-2")).toBe(false);
    expect(esCentroDePlaza({ tipo: "TALLER", referencia }, "plz-1")).toBe(false);
    expect(
      esCentroDePlaza(
        { tipo: "INMUEBLE", referencia: { ...referencia, modulo: "obra" } },
        "plz-1",
      ),
    ).toBe(false);
    expect(esCentroDePlaza({ tipo: "INMUEBLE" }, "plz-1")).toBe(false);
  });
});
