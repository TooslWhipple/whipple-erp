import { describe, expect, it } from "vitest";

import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";

import {
  DIAS_DE_ALERTA_DE_CIERRE,
  diasParaCerrar,
  nivelDeEncaje,
  puntuacionDeEncaje,
} from "../dominio/licitaciones-de-venta";
import {
  semillaDecisionesDeLicitacion,
  semillaEscaneosDeLicitaciones,
  semillaLicitacionesDeVenta,
} from "./semillas-venta";

const FECHAS = ["2026-12-07", "2027-01-01", "2027-03-01"];

describe.each(FECHAS)("semilla de licitaciones de venta con hoy %s", (hoy) => {
  const licitaciones = semillaLicitacionesDeVenta(hoy);

  it("son cinco por validar con los cinco encajes de la captura y los tres niveles", () => {
    expect(licitaciones).toHaveLength(5);
    expect(licitaciones.every((l) => l.estado === "POR_VALIDAR")).toBe(true);
    const encajes = licitaciones.map((l) => puntuacionDeEncaje(l.valoraciones));
    expect(encajes[0]).toBeGreaterThanOrEqual(90);
    expect(encajes).toContain(85);
    expect(encajes.some((e) => e >= 70 && e <= 79)).toBe(true);
    expect(encajes.some((e) => e >= 60 && e <= 69)).toBe(true);
    expect(encajes.some((e) => e < 50)).toBe(true);
    expect(new Set(encajes.map(nivelDeEncaje))).toEqual(
      new Set(["ALTO", "MEDIO", "BAJO"]),
    );
  });

  it("los folios no se repiten y siguen LV-AAAA-NNNN", () => {
    const folios = licitaciones.map((l) => l.folio);
    expect(new Set(folios).size).toBe(folios.length);
    for (const folio of folios) expect(folio).toMatch(/^LV-\d{4}-\d{4}$/);
  });

  it("ningún cierre queda antes de hoy, todos caen entre 3 y 20 días y uno avisa", () => {
    const dias = licitaciones.map((l) => diasParaCerrar(l, hoy));
    for (const d of dias) {
      expect(d).toBeGreaterThanOrEqual(3);
      expect(d).toBeLessThanOrEqual(20);
    }
    expect(dias.some((d) => d <= DIAS_DE_ALERTA_DE_CIERRE)).toBe(true);
  });

  it("cada partida sugerida trae cantidad entera positiva", () => {
    for (const licitacion of licitaciones) {
      expect(licitacion.prePropuesta.partidas.length).toBeGreaterThan(0);
      for (const partida of licitacion.prePropuesta.partidas) {
        expect(Number.isInteger(partida.cantidad) && partida.cantidad > 0).toBe(true);
      }
    }
  });

  it("los escaneos fechan la detección y suman lo que dicen sus portales y las licitaciones", () => {
    const escaneos = semillaEscaneosDeLicitaciones(hoy);
    expect(escaneos).toHaveLength(3);
    expect(escaneos.every((e) => e.fecha < hoy)).toBe(true);
    for (const escaneo of escaneos) {
      expect(escaneo.porPortal).toHaveLength(8);
      expect(escaneo.porPortal.reduce((t, p) => t + p.nuevas, 0)).toBe(escaneo.nuevas);
      expect(escaneo.nuevas).toBe(
        licitaciones.filter((l) => l.detectadaEn === escaneo.fecha).length,
      );
      expect(escaneo.nuevas).toBeGreaterThanOrEqual(1);
      expect(escaneo.nuevas).toBeLessThanOrEqual(3);
    }
    expect(escaneos.reduce((t, e) => t + e.nuevas, 0)).toBe(licitaciones.length);
  });

  it("las tres decisiones son ajustes de licitaciones sembradas, que siguen por validar con su nota", () => {
    const decisiones = semillaDecisionesDeLicitacion(hoy);
    expect(decisiones).toHaveLength(3);
    for (const decision of decisiones) {
      expect(decision.accion).toBe("AJUSTAR");
      const licitacion = licitaciones.find((l) => l.id === decision.licitacionId);
      expect(licitacion?.estado).toBe("POR_VALIDAR");
      expect(licitacion?.prePropuesta.notaDeAjuste).toBeDefined();
      expect(decision.fecha.endsWith("-06:00")).toBe(true);
    }
  });

  it("ningún texto nombra un sistema de origen", () => {
    for (const licitacion of licitaciones) {
      expect(sistemasEn(`${licitacion.titulo} ${licitacion.convocante}`)).toEqual([]);
    }
  });

  it("la semilla es idéntica con la misma fecha", () => {
    expect(semillaLicitacionesDeVenta(hoy)).toEqual(licitaciones);
    expect(semillaEscaneosDeLicitaciones(hoy)).toEqual(
      semillaEscaneosDeLicitaciones(hoy),
    );
    expect(semillaDecisionesDeLicitacion(hoy)).toEqual(
      semillaDecisionesDeLicitacion(hoy),
    );
  });
});
