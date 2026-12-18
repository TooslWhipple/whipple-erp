import { describe, expect, it } from "vitest";

import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import {
  semillaConfiguracionDeIntegracion,
  semillaLotesDeSincronizacion,
} from "./semillas";

const HOY = "2026-12-07";

describe("semilla de la sincronización con ERP externo", () => {
  it("hay una sola configuración con los valores por omisión", () => {
    const filas = semillaConfiguracionDeIntegracion(HOY);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      destino: "SAP_BUSINESS_ONE",
      entidadesActivas: ["POLIZAS"],
      automatica: false,
    });
  });

  it("hay seis lotes, uno con rechazos, todos de antes de hoy y con su desfase de la demo", () => {
    const lotes = semillaLotesDeSincronizacion(HOY);
    expect(lotes).toHaveLength(6);
    expect(lotes.filter((lote) => lote.estado === "CON_RECHAZOS")).toHaveLength(1);
    for (const lote of lotes) {
      expect(lote.fecha < HOY).toBe(true);
      expect(lote.creadoEn.endsWith("-06:00")).toBe(true);
      expect(lote.usuarioId).toBe(lote.automatico ? "sistema" : "usr-002");
    }
  });

  it("los de pólizas son manuales, de un mes anterior al de hoy y de una sucursal de la demo", () => {
    const polizas = semillaLotesDeSincronizacion(HOY).filter(
      (lote) => lote.entidad === "POLIZAS",
    );
    expect(polizas.length).toBeGreaterThan(0);
    for (const lote of polizas) {
      expect(lote.automatico).toBe(false);
      expect(lote.periodo !== undefined && lote.periodo < HOY.slice(0, 7)).toBe(true);
      expect(IDS_SUCURSALES_DEMO).toContain(lote.sucursalId);
    }
  });
});
