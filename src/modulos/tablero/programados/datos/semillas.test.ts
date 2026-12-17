import { describe, expect, it } from "vitest";

import { semillaUsuarios } from "@/nucleo/sesion/semilla";

import { TIPOS_DE_REPORTE_PROGRAMABLE, errorDeReporte } from "../dominio";
import { semillaReportesProgramados } from "./semillas";

const HOY = "2026-12-07";

describe("semilla de reportes programados", () => {
  const reportes = semillaReportesProgramados(HOY);

  it("son cinco definiciones activas con ids rpg-0001 a rpg-0005", () => {
    expect(reportes.map((r) => r.id)).toEqual([
      "rpg-0001",
      "rpg-0002",
      "rpg-0003",
      "rpg-0004",
      "rpg-0005",
    ]);
    expect(reportes.every((r) => r.activo)).toBe(true);
  });

  it("traen destinatarios que existen, tipos válidos y días coherentes con su frecuencia", () => {
    const usuarios = new Set(semillaUsuarios(HOY).map((u) => u.id));
    const tipos = TIPOS_DE_REPORTE_PROGRAMABLE.map((t) => t.tipo);
    for (const reporte of reportes) {
      expect(errorDeReporte(reporte), reporte.id).toBeNull();
      expect(tipos, reporte.id).toContain(reporte.tipo);
      for (const id of reporte.destinatarioIds) {
        expect(usuarios.has(id), `${reporte.id}: ${id}`).toBe(true);
      }
      expect(reporte.diaDeSemana !== undefined, reporte.id).toBe(
        reporte.frecuencia === "SEMANAL",
      );
      expect(reporte.diaDelMes !== undefined, reporte.id).toBe(
        reporte.frecuencia === "MENSUAL",
      );
    }
  });

  it("cartera también va a Finanzas", () => {
    const cartera = reportes.find((r) => r.tipo === "antiguedad-cobrar");
    expect(cartera?.destinatarioIds).toEqual(["usr-001", "usr-003"]);
  });
});
