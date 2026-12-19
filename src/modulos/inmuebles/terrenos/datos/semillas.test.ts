import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { semillaProyectos } from "@/modulos/proyectos";
import type { FechaISO } from "@/nucleo/tipos";

import { evaluarTerreno } from "../dominio/criterios";
import { seVendenLotes, semaforoDesarrollo } from "../dominio/desarrollos";
import {
  ESTADOS_LOTE,
  agruparPorManzana,
  apartadoLoteVencido,
  conteoPorEstado,
  expedienteLoteCompleto,
} from "../dominio/lotes";
import { semillaGeocercas, semillaTerrenos } from "./semillas";

const FECHAS: readonly FechaISO[] = ["2026-01-02", "2026-12-13", "2027-08-30"];

describe.each(FECHAS)("semilla de terrenos con hoy %s", (hoy) => {
  const { desarrollos, lotes } = semillaTerrenos(hoy);

  it("es determinista, con 6 desarrollos y unos 200 lotes dentro del tope de filas", () => {
    expect(semillaTerrenos(hoy)).toEqual({ desarrollos, lotes });
    expect(desarrollos).toHaveLength(6);
    expect(lotes.length).toBeGreaterThanOrEqual(180);
    expect(lotes.length).toBeLessThanOrEqual(220);
    expect(new Set(lotes.map((l) => l.id)).size).toBe(lotes.length);
    expect(new Set(desarrollos.map((d) => d.etapa)).size).toBe(6);
  });

  it("dos desarrollos lotificados, en preventa o abierto, uno de 7 manzanas por 12 lotes", () => {
    const lotificados = desarrollos.filter((d) =>
      lotes.some((l) => l.desarrolloId === d.id),
    );
    expect(lotificados).toHaveLength(2);
    for (const desarrollo of lotificados) expect(seVendenLotes(desarrollo)).toBe(true);
    const manzanas = agruparPorManzana(
      lotes.filter((l) => l.desarrolloId === "des-0001"),
    );
    expect(manzanas).toHaveLength(7);
    expect(manzanas.every((m) => m.lotes.length === 12)).toBe(true);
    const capturado = lotes.find(
      (l) => l.desarrolloId === "des-0001" && l.clave === "M3-L7",
    );
    expect(capturado).toMatchObject({ estado: "APARTADO", superficieM2: 160 });
  });

  it("trae los cuatro estados, apartados vencidos y escriturados con su expediente completo", () => {
    const conteo = conteoPorEstado(lotes);
    for (const estado of ESTADOS_LOTE) expect(conteo[estado]).toBeGreaterThan(0);
    expect(lotes.some((l) => apartadoLoteVencido(l, hoy))).toBe(true);
    for (const lote of lotes.filter((l) => l.estado === "ESCRITURADO")) {
      expect(expedienteLoteCompleto(lote.expediente)).toBe(true);
    }
    expect(
      lotes.some((l) => l.estado === "VENDIDO" && expedienteLoteCompleto(l.expediente)),
    ).toBe(true);
  });

  it("los documentos sembrados están entregados y sin archivo; los clientes existen", () => {
    const clientes = new Set(semillaClientes(hoy).map((c) => c.id));
    for (const lote of lotes) {
      for (const documento of lote.expediente) {
        expect(documento.entregadoEl).toBeTruthy();
        expect(documento.adjunto).toBeUndefined();
      }
      if (lote.clienteId) expect(clientes.has(lote.clienteId)).toBe(true);
      expect(lote.clienteId === undefined).toBe(lote.estado === "DISPONIBLE");
    }
  });

  it("hay un desarrollo atrasado (rojo) y las ligas a proyectos existen", () => {
    expect(desarrollos.some((d) => semaforoDesarrollo(d, hoy) === "ROJO")).toBe(true);
    const proyectos = new Set(semillaProyectos(hoy).map((p) => p.id));
    const ligados = desarrollos.filter((d) => d.proyectoId !== undefined);
    expect(ligados).toHaveLength(2);
    for (const d of ligados) expect(proyectos.has(d.proyectoId ?? "")).toBe(true);
  });
});

describe.each(FECHAS)("semilla de geocercas con hoy %s", (hoy) => {
  const geocercas = semillaGeocercas(hoy);
  const { desarrollos } = semillaTerrenos(hoy);

  it("trae de 6 a 10 zonas de los tres tipos, con ids únicos", () => {
    expect(geocercas.length).toBeGreaterThanOrEqual(6);
    expect(geocercas.length).toBeLessThanOrEqual(10);
    expect(new Set(geocercas.map((g) => g.id)).size).toBe(geocercas.length);
    expect(new Set(geocercas.map((g) => g.tipo))).toEqual(
      new Set(["INTERES", "RESTRICCION", "PLUSVALIA"]),
    );
  });

  it("cada polígono está cerrado y encierra un área", () => {
    for (const { poligono } of geocercas) {
      expect(poligono.length).toBeGreaterThanOrEqual(4);
      expect(poligono.at(-1)).toEqual(poligono[0]);
    }
  });

  it("los desarrollos sembrados salen en verde, amarillo y rojo", () => {
    const colores = new Set(
      desarrollos.map((d) => evaluarTerreno(d, geocercas).semaforo),
    );
    expect(colores).toEqual(new Set(["VERDE", "AMARILLO", "ROJO"]));
  });
});
