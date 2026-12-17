import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { indicadoresDelMes, fechaDeRecoleccion } from "../dominio/indicadores";
import { ESTADOS_DE_SERVICIO, HITOS_DE_TRAZABILIDAD } from "../dominio/trazabilidad";
import {
  CLIENTE_GENERADOR_DEMO_ID,
  CLIENTES_GENERADORES_DEMO,
  SERVICIO_PENDIENTE_DEMO_ID,
} from "./demo";
import { semillaServiciosDeRecoleccion } from "./semillas";

const HOY = "2026-12-16";
const FECHAS: readonly FechaISO[] = ["2026-01-01", "2026-03-31", "2026-12-31", HOY];

describe("semilla de recolección", () => {
  it("es la misma con la misma fecha", () => {
    expect(semillaServiciosDeRecoleccion(HOY)).toEqual(
      semillaServiciosDeRecoleccion(HOY),
    );
  });

  it.each(FECHAS)("no pasa de 120 filas ni repite ids ni folios (%s)", (hoy) => {
    const servicios = semillaServiciosDeRecoleccion(hoy);
    /* Seis pendientes y al menos cuatro recolecciones por cliente en los dos meses cerrados. */
    expect(servicios.length).toBeGreaterThanOrEqual(6 + 6 * 2 * 4);
    expect(servicios.length).toBeLessThanOrEqual(120);
    expect(new Set(servicios.map((s) => s.id)).size).toBe(servicios.length);
    expect(new Set(servicios.map((s) => s.folio)).size).toBe(servicios.length);
    expect(servicios.every((s) => /^REC-\d{4}-\d{4}$/.test(s.folio))).toBe(true);
  });

  it.each(FECHAS)(
    "ningún servicio tiene fecha futura salvo los pendientes (%s)",
    (hoy) => {
      const servicios = semillaServiciosDeRecoleccion(hoy);
      for (const servicio of servicios) {
        if (servicio.estado !== "PENDIENTE") {
          expect(servicio.fecha < hoy).toBe(true);
          expect(servicio.hitos.every((h) => h.momento.slice(0, 10) < hoy)).toBe(true);
        }
      }
      expect(
        servicios.filter((s) => s.estado === "PENDIENTE").length,
      ).toBeLessThanOrEqual(6);
    },
  );

  it.each(FECHAS)(
    "los hitos de cada servicio van en orden de estado y de momento (%s)",
    (hoy) => {
      for (const servicio of semillaServiciosDeRecoleccion(hoy)) {
        const estados = servicio.hitos.map((h) => h.estado);
        expect(estados).toEqual(HITOS_DE_TRAZABILIDAD.slice(0, estados.length));
        const momentos = servicio.hitos.map((h) => h.momento);
        expect([...momentos].sort()).toEqual(momentos);
        expect(new Set(momentos).size).toBe(momentos.length);
        if (estados.length > 0) expect(servicio.estado).toBe(estados.at(-1));
      }
    },
  );

  it("los de más de tres días traen la cadena completa", () => {
    for (const servicio of semillaServiciosDeRecoleccion(HOY)) {
      const recoleccion = fechaDeRecoleccion(servicio);
      if (recoleccion !== undefined && recoleccion < sumarDias(HOY, -3)) {
        expect(servicio.hitos).toHaveLength(4);
      }
    }
  });

  it("un servicio recolectado trae partidas y uno pendiente no", () => {
    for (const servicio of semillaServiciosDeRecoleccion(HOY)) {
      if (servicio.estado === "PENDIENTE") {
        expect(servicio.partidas).toEqual([]);
        expect(servicio.tiposDeResiduo.length).toBeGreaterThan(0);
      } else {
        expect(servicio.partidas.length).toBeGreaterThan(0);
        expect(servicio.partidas.every((p) => p.kg > 0)).toBe(true);
        expect(
          servicio.partidas.every((p) => servicio.tiposDeResiduo.includes(p.tipo)),
        ).toBe(true);
      }
    }
  });

  it("nunca siembra servicios asignados ni en camino, ni con ruta", () => {
    const servicios = semillaServiciosDeRecoleccion(HOY);
    expect(
      servicios.some((s) => s.estado === "ASIGNADO" || s.estado === "EN_CAMINO"),
    ).toBe(false);
    expect(servicios.some((s) => s.rutaId !== undefined)).toBe(false);
    expect(servicios.every((s) => ESTADOS_DE_SERVICIO.includes(s.estado))).toBe(true);
  });

  it("los clientes generadores existen, están activos y reparten sus servicios en las dos sucursales", () => {
    const clientes = new Map(semillaClientes(HOY).map((c) => [c.id, c]));
    for (const generador of CLIENTES_GENERADORES_DEMO) {
      expect(clientes.get(generador.clienteId)?.activo).toBe(true);
    }
    const servicios = semillaServiciosDeRecoleccion(HOY);
    expect(new Set(servicios.map((s) => s.clienteId)).size).toBe(6);
    expect(new Set(servicios.map((s) => s.sucursalId))).toEqual(
      new Set(["suc-001", "suc-002"]),
    );
  });

  it.each(FECHAS)(
    "el cliente demo trae el recolectado de ayer con sus cuatro hitos y el pendiente de hoy (%s)",
    (hoy) => {
      const delDemo = semillaServiciosDeRecoleccion(hoy).filter(
        (s) => s.clienteId === CLIENTE_GENERADOR_DEMO_ID,
      );
      expect(delDemo.every((s) => s.sucursalId === "suc-001")).toBe(true);
      const ayer = delDemo.find((s) => fechaDeRecoleccion(s) === sumarDias(hoy, -1));
      expect(ayer?.hitos.map((h) => h.estado)).toEqual(HITOS_DE_TRAZABILIDAD);
      expect(ayer?.estado).toBe("EN_PLANTA");
      const pendiente = delDemo.find((s) => s.id === SERVICIO_PENDIENTE_DEMO_ID);
      expect(pendiente).toMatchObject({ estado: "PENDIENTE", fecha: hoy, hitos: [] });
      expect(pendiente?.rutaId).toBeUndefined();
    },
  );

  it.each(FECHAS.filter((f) => !f.endsWith("-01")))(
    "el cliente demo tiene toneladas en el mes en curso y comparativo con el anterior (%s)",
    (hoy) => {
      const delDemo = semillaServiciosDeRecoleccion(hoy).filter(
        (s) => s.clienteId === CLIENTE_GENERADOR_DEMO_ID,
      );
      const delMes = indicadoresDelMes(delDemo, hoy.slice(0, 7), hoy);
      expect(delMes.kg).toBeGreaterThan(1000);
      expect(delMes.variacion).toBeDefined();
    },
  );
});
