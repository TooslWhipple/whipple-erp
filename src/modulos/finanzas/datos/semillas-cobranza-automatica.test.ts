import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import { semillaCuentasPorCobrar } from "./semillas";
import {
  semillaEnviosCobranza,
  semillaReglasCobranza,
} from "./semillas-cobranza-automatica";

const HOY = "2026-12-15";
const FECHAS = ["2026-12-02", "2026-12-07", HOY, "2026-12-30", "2027-01-03"];

describe("semilla de la cobranza automática", () => {
  const reglas = semillaReglasCobranza(HOY);
  const envios = semillaEnviosCobranza(HOY);

  it("hay nueve reglas por sucursal y cuatro activas", () => {
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const propias = reglas.filter((regla) => regla.sucursalId === sucursalId);
      expect(propias).toHaveLength(9);
      expect(propias.filter((regla) => regla.activa)).toHaveLength(4);
    }
  });

  it("cada envío apunta a una cuenta y una regla que existen, de su sucursal", () => {
    const cuentas = new Map(
      semillaCuentasPorCobrar(HOY).map((cuenta) => [cuenta.id, cuenta]),
    );
    const porId = new Map(reglas.map((regla) => [regla.id, regla]));
    expect(envios.length).toBeGreaterThan(0);
    for (const envio of envios) {
      expect(cuentas.get(envio.cuentaId)?.sucursalId, envio.id).toBe(envio.sucursalId);
      expect(porId.get(envio.reglaId)?.sucursalId, envio.id).toBe(envio.sucursalId);
    }
  });

  it("todos son exitosos, sin mensaje y de las dos semanas anteriores", () => {
    expect(envios.length).toBeLessThanOrEqual(300);
    for (const envio of envios) {
      expect(envio.estado).toBe("ENVIADO");
      expect(envio.mensajeId).toBeUndefined();
      expect(
        envio.fecha >= sumarDias(HOY, -14) && envio.fecha <= sumarDias(HOY, -1),
      ).toBe(true);
    }
  });

  it("se arma sin errores con distintas fechas", () => {
    for (const fecha of FECHAS) {
      expect(semillaReglasCobranza(fecha)).toHaveLength(18);
      expect(semillaEnviosCobranza(fecha).length).toBeLessThanOrEqual(300);
    }
  });
});
