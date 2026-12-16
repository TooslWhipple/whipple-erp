import { describe, expect, it } from "vitest";

import { hojaAbierta } from "../dominio/hojas-recuperacion";
import { semillaCuentasPorCobrar } from "./semillas";
import { semillaHojasRecuperacion } from "./semillas-hojas";

const HOY = "2026-12-15";
const FECHAS = ["2026-12-02", "2026-12-07", HOY, "2026-12-30", "2027-01-03"];

describe("semilla de hojas de recuperación", () => {
  const hojas = semillaHojasRecuperacion(HOY);
  const cuentas = new Map(
    semillaCuentasPorCobrar(HOY).map((cuenta) => [cuenta.id, cuenta]),
  );

  it("trae unas 10 hojas sobre cuentas vencidas reales, de ambos orígenes", () => {
    expect(hojas).toHaveLength(10);
    for (const hoja of hojas) {
      const cuenta = cuentas.get(hoja.cuentaId);
      expect(cuenta?.sucursalId, hoja.folio).toBe(hoja.sucursalId);
      expect(cuenta?.clienteId).toBe(hoja.clienteId);
      expect(cuenta?.fechaVencimiento && cuenta.fechaVencimiento < HOY).toBe(true);
      expect(hoja.folio).toMatch(/^HR-\d{4}-\d{4}$/);
    }
    expect(new Set(hojas.map((hoja) => hoja.origen)).size).toBe(2);
    expect(new Set(hojas.map((hoja) => hoja.folio)).size).toBe(hojas.length);
  });

  it("las recuperadas son de mercancía y no hay dos hojas abiertas sobre una cuenta", () => {
    for (const hoja of hojas.filter((h) => h.estado === "RECUPERADA")) {
      expect(hoja.tipo).toBe("MERCANCIA");
      expect(hoja.condicion).toBeDefined();
    }
    const abiertas = hojas.filter(hojaAbierta).map((hoja) => hoja.cuentaId);
    expect(new Set(abiertas).size).toBe(abiertas.length);
  });

  it("se arma sin errores con distintas fechas", () => {
    for (const fecha of FECHAS) {
      expect(semillaHojasRecuperacion(fecha).length).toBeLessThanOrEqual(300);
    }
  });
});
