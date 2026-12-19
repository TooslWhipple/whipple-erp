import { describe, expect, it } from "vitest";

import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import { semillaProyectos } from "../../datos/semillas";
import { abastoDeServicio, focosDe } from "../dominio/expedientes";
import {
  ETAPAS_DE_SERVICIO,
  LINEAS_DE_SERVICIO,
  TIPOS_DE_SERVICIO,
  estaCerrado,
  estadoVisibleDeEtapa,
} from "../dominio/servicios";
import { SERVICIO_CON_FOCOS_DEMO_ID, SERVICIO_DE_OTRA_SUCURSAL_DEMO_ID } from "./demo";
import { semillaServicios } from "./semillas";

/** Un jueves, un lunes, un domingo y un inicio de año: la semilla se calcula desde `hoy`. */
const FECHAS_DE_SIEMBRA = ["2026-12-17", "2026-12-14", "2026-12-20", "2027-01-03"];

describe.each(FECHAS_DE_SIEMBRA)("semilla de servicios sembrada el %s", (hoy) => {
  const servicios = semillaServicios(hoy);

  it("siembra 24 servicios, doce por sucursal, con tipos y líneas variados", () => {
    expect(servicios).toHaveLength(24);
    expect(servicios.map((s) => s.id)).toEqual(
      Array.from({ length: 24 }, (_, i) => `srv-${String(i + 1).padStart(4, "0")}`),
    );
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const suyos = servicios.filter((s) => s.sucursalId === sucursalId);
      expect(suyos).toHaveLength(12);
      expect(new Set(suyos.map((s) => s.zona)).size).toBe(3);
    }
    expect(new Set(servicios.map((s) => s.tipo))).toEqual(new Set(TIPOS_DE_SERVICIO));
    expect(new Set(servicios.map((s) => s.linea))).toEqual(new Set(LINEAS_DE_SERVICIO));
  });

  it("los folios son únicos y con la forma SRV-AAAA-NNNN", () => {
    const folios = servicios.map((s) => s.folio);
    expect(new Set(folios).size).toBe(folios.length);
    expect(folios.every((f) => /^SRV-\d{4}-\d{4}$/.test(f))).toBe(true);
  });

  it("cada servicio trae seis etapas ordenadas con fechas dentro del periodo", () => {
    for (const s of servicios) {
      expect(s.etapas.map((e) => e.etapa)).toEqual(ETAPAS_DE_SERVICIO);
      s.etapas.forEach((etapa, i) => {
        expect(etapa.fechaPlan >= s.inicio && etapa.fechaPlan <= s.fin).toBe(true);
        if (i > 0) expect(etapa.fechaPlan >= s.etapas[i - 1].fechaPlan).toBe(true);
        if (etapa.estado === "COMPLETA") {
          expect(etapa.fechaReal !== undefined && etapa.fechaReal <= hoy).toBe(true);
          expect(etapa.evidencia.length).toBeGreaterThan(0);
        } else {
          expect(etapa.fechaReal).toBeUndefined();
          expect(etapa.evidencia).toEqual([]);
        }
      });
    }
  });

  it("hay servicios con etapa en atención, con backorder y cerrados", () => {
    expect(
      servicios.some((s) =>
        s.etapas.some((e) => estadoVisibleDeEtapa(e, hoy) === "ATENCION"),
      ),
    ).toBe(true);
    expect(servicios.some((s) => abastoDeServicio(s).pendiente > 0)).toBe(true);
    expect(servicios.some(estaCerrado)).toBe(true);
    expect(servicios.some((s) => abastoDeServicio(s).fillRate === null)).toBe(true);
  });

  it("los servicios demo del recorrido conservan su condición", () => {
    const conFocos = servicios.find((s) => s.id === SERVICIO_CON_FOCOS_DEMO_ID);
    expect(conFocos && focosDe(conFocos, hoy)).toBeGreaterThan(0);
    expect(conFocos?.sucursalId).toBe("suc-001");
    expect(
      servicios.find((s) => s.id === SERVICIO_DE_OTRA_SUCURSAL_DEMO_ID)?.sucursalId,
    ).toBe("suc-002");
  });

  it("los proyectos bajo contrato se ligan a un proyecto en curso de su sucursal", () => {
    const proyectos = semillaProyectos(hoy);
    for (const s of servicios.filter((x) => x.tipo === "PROYECTO_BAJO_CONTRATO")) {
      const proyecto = proyectos.find((p) => p.id === s.proyectoId);
      expect(proyecto?.estado).toBe("EN_CURSO");
      expect(proyecto?.sucursalId).toBe(s.sucursalId);
      expect(s.clienteId).toBe(proyecto?.clienteId);
    }
  });

  it("en cada sucursal, las ocho semanas de la eficiencia tienen etapas programadas", () => {
    const lunes = lunesDeSemana(hoy);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const etapas = servicios
        .filter((s) => s.sucursalId === sucursalId)
        .flatMap((s) => s.etapas);
      for (let semana = 0; semana < 8; semana++) {
        const desde = sumarDias(lunes, -7 * semana);
        const hasta = sumarDias(desde, 6);
        const programadas = etapas.filter(
          (e) => e.fechaPlan >= desde && e.fechaPlan <= hasta && e.fechaPlan <= hoy,
        );
        expect(programadas.length, `${sucursalId}, semana del ${desde}`).toBeGreaterThan(
          0,
        );
      }
    }
  });
});
