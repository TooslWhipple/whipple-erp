import { describe, expect, it } from "vitest";

import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";

import { cierresPendientes, esperadoPorMetodo, totalEsperado } from "../dominio/cierres";
import { semillaPagos } from "./semillas";
import { semillaCierresDiarios } from "./semillas-cierres";

const HOY = "2026-12-15";
const cierres = semillaCierresDiarios(HOY);
const pagos = semillaPagos(HOY);

describe("semilla de cierres diarios", () => {
  it("solo cierres CERRADO de días anteriores, de usuarios de Finanzas, calculados de sus cobros", () => {
    const deFinanzas = new Set(
      semillaUsuarios(HOY)
        .filter((usuario) => usuario.rolId === "rol-finanzas")
        .map((usuario) => usuario.id),
    );
    expect(cierres.length).toBeGreaterThan(0);
    expect(cierres.length).toBeLessThanOrEqual(300);
    for (const cierre of cierres) {
      expect(cierre.estado).toBe("CERRADO");
      expect(cierre.fecha < HOY).toBe(true);
      expect(deFinanzas.has(cierre.asesorId)).toBe(true);
      expect(cierre.esperado).toEqual(
        esperadoPorMetodo(pagos, cierre.asesorId, cierre.fecha),
      );
      expect(totalEsperado(cierre.esperado)).toBeGreaterThan(0);
      if (cierre.esperado.EFECTIVO === 0) {
        expect(cierre.efectivoEntregado).toBe(0);
      }
    }
    expect(cierres.some((cierre) => cierre.diferencia < 0)).toBe(true);
    expect(new Set(cierres.map((c) => `${c.asesorId}|${c.fecha}`)).size).toBe(
      cierres.length,
    );
    expect(cierres.every((cierre) => cierre.asesorId !== USUARIO_SISTEMA)).toBe(true);
  });

  it("deja uno o dos días de la última semana sin cerrar", () => {
    const pendientes = cierresPendientes(pagos, cierres, HOY);
    expect(pendientes.length).toBeGreaterThanOrEqual(1);
    expect(pendientes.length).toBeLessThanOrEqual(2);
  });

  it("se arma con otras fechas", () => {
    expect(() => semillaCierresDiarios("2027-01-03")).not.toThrow();
    expect(semillaCierresDiarios(HOY)).toEqual(cierres);
  });
});
