import { describe, expect, it } from "vitest";

import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";

import {
  OPORTUNIDADES_SIMULADAS,
  PORTALES_SIMULADOS,
  licitacionDeOportunidad,
  nuevasDelEscaneo,
  partidasSugeridas,
  resumenPorPortal,
  textoDeEscaneo,
} from "./escaneo";
import { puntuacionDeEncaje } from "./licitaciones-de-venta";

const HOY = "2026-12-07";
const FECHAS = ["2026-12-07", "2026-12-08", "2026-12-09", "2027-01-15", "2027-03-01"];

/** Todas las oportunidades con `usos`, menos las de `excepciones`. */
function usosDe(usos: number, excepciones: Record<string, number> = {}) {
  return new Map(
    OPORTUNIDADES_SIMULADAS.map((o) => [o.id, excepciones[o.id] ?? usos] as const),
  );
}

describe("portales y oportunidades simulados", () => {
  it("son ocho portales con ids únicos y dieciséis oportunidades de portales conocidos", () => {
    expect(PORTALES_SIMULADOS).toHaveLength(8);
    expect(new Set(PORTALES_SIMULADOS.map((p) => p.id)).size).toBe(8);
    expect(OPORTUNIDADES_SIMULADAS).toHaveLength(16);
    expect(new Set(OPORTUNIDADES_SIMULADAS.map((o) => o.id)).size).toBe(16);
    const portales = new Set(PORTALES_SIMULADOS.map((p) => p.id));
    for (const oportunidad of OPORTUNIDADES_SIMULADAS) {
      expect(portales.has(oportunidad.portalId), oportunidad.id).toBe(true);
      expect(oportunidad.diasAlCierre, oportunidad.id).toBeGreaterThanOrEqual(2);
      expect(oportunidad.diasAlCierre, oportunidad.id).toBeLessThanOrEqual(30);
      expect(oportunidad.valoraciones, oportunidad.id).toHaveLength(4);
    }
  });

  it("ningún título, convocante ni portal nombra un sistema de origen", () => {
    const textos = [
      ...PORTALES_SIMULADOS.map((p) => p.nombre),
      ...OPORTUNIDADES_SIMULADAS.flatMap((o) => [
        o.titulo,
        o.convocante,
        o.alcance,
        ...o.valoraciones.flatMap((v) => (v.nota ? [v.nota] : [])),
      ]),
    ];
    for (const texto of textos) expect(sistemasEn(texto), texto).toEqual([]);
  });

  it("las cinco primeras dan los cinco encajes de la captura", () => {
    expect(
      OPORTUNIDADES_SIMULADAS.slice(0, 5).map((o) => puntuacionDeEncaje(o.valoraciones)),
    ).toEqual([92, 85, 78, 64, 41]);
  });
});

describe("nuevasDelEscaneo", () => {
  it("el mismo día y los mismos usos dan las mismas nuevas, de una a tres", () => {
    for (const fecha of FECHAS) {
      const nuevas = nuevasDelEscaneo(fecha, usosDe(0));
      expect(nuevasDelEscaneo(fecha, usosDe(0))).toEqual(nuevas);
      expect(nuevas.length, fecha).toBeGreaterThanOrEqual(1);
      expect(nuevas.length, fecha).toBeLessThanOrEqual(3);
    }
  });

  it("una oportunidad usada no se repite mientras otra lleve cero usos", () => {
    for (const fecha of FECHAS) {
      const usos = usosDe(1, { "opo-07": 0, "opo-12": 0 });
      const nuevas = nuevasDelEscaneo(fecha, usos);
      const sinUso = nuevas.filter((o) => usos.get(o.id) === 0).map((o) => o.id);
      expect(sinUso.length, fecha).toBe(Math.min(nuevas.length, 2));
      expect(
        nuevas.slice(0, sinUso.length).every((o) => usos.get(o.id) === 0),
        fecha,
      ).toBe(true);
    }
  });

  it("con las dieciséis usadas una vez vuelve a ofrecer: el fondo no se agota", () => {
    for (const fecha of FECHAS) {
      expect(nuevasDelEscaneo(fecha, usosDe(1)).length, fecha).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("textoDeEscaneo", () => {
  it("dice cuántas creó o que ya se escaneó hoy", () => {
    expect(textoDeEscaneo(1, false)).toBe("Se revisaron 8 portales: 1 licitación nueva.");
    expect(textoDeEscaneo(3, true)).toBe(
      "Ya se escaneó hoy (3 licitaciones nuevas): no se creó nada.",
    );
  });
});

describe("resumenPorPortal", () => {
  it("cuenta las licitaciones de cada uno de los ocho portales, en su orden", () => {
    const resumen = resumenPorPortal([
      { portalId: "portal-agua" },
      { portalId: "portal-agua" },
      { portalId: "portal-salud" },
    ]);
    expect(resumen.map((r) => r.portalId)).toEqual(PORTALES_SIMULADOS.map((p) => p.id));
    expect(resumen.find((r) => r.portalId === "portal-agua")?.nuevas).toBe(2);
    expect(resumen.find((r) => r.portalId === "portal-salud")?.nuevas).toBe(1);
    expect(resumen.reduce((total, r) => total + r.nuevas, 0)).toBe(3);
  });
});

describe("partidasSugeridas", () => {
  const productos = [
    { id: "prod-1", activo: true },
    { id: "prod-2", activo: false },
    { id: "prod-3", activo: true },
    { id: "prod-4", activo: true },
    { id: "prod-5", activo: false },
  ];

  it("de una a cuatro, solo activos, cantidades enteras positivas y deterministas", () => {
    for (const semilla of ["a", "b", "c", "opo-01:2026-12-04", "opo-09:2027-01-02"]) {
      const partidas = partidasSugeridas(productos, semilla);
      expect(partidasSugeridas(productos, semilla)).toEqual(partidas);
      expect(partidas.length).toBeGreaterThanOrEqual(1);
      expect(partidas.length).toBeLessThanOrEqual(3);
      for (const partida of partidas) {
        expect(["prod-1", "prod-3", "prod-4"]).toContain(partida.productoId);
        expect(Number.isInteger(partida.cantidad) && partida.cantidad > 0).toBe(true);
      }
      expect(new Set(partidas.map((p) => p.productoId)).size).toBe(partidas.length);
    }
  });

  it("sin productos activos no sugiere nada", () => {
    expect(partidasSugeridas([{ id: "prod-2", activo: false }], "a")).toEqual([]);
  });
});

describe("licitacionDeOportunidad", () => {
  it("nace por validar, con cierre a sus días desde la detección", () => {
    const [oportunidad] = OPORTUNIDADES_SIMULADAS;
    const licitacion = licitacionDeOportunidad(oportunidad, HOY, [
      { id: "prod-1", activo: true },
    ]);
    expect(licitacion).toMatchObject({
      origenId: oportunidad.id,
      portalId: oportunidad.portalId,
      detectadaEn: HOY,
      cierre: "2026-12-13",
      estado: "POR_VALIDAR",
    });
    expect(licitacion.prePropuesta.partidas[0].productoId).toBe("prod-1");
  });
});
