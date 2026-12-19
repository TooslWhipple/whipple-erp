import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";

import { resumenDeCredito } from "../dominio/credito";
import { semillaCuentasPorCobrar } from "./semillas";
import { semillaLineasDeCredito, semillaSolicitudesDeCredito } from "./semillas-credito";

const FECHAS = ["2026-12-02", "2026-12-07", "2026-12-15", "2026-12-30", "2027-01-03"];
const HOY = "2026-12-15";

describe("semilla de crédito", () => {
  const lineas = semillaLineasDeCredito(HOY);
  const solicitudes = semillaSolicitudesDeCredito(HOY);
  const clientes = semillaClientes(HOY);
  const cuentas = semillaCuentasPorCobrar(HOY);

  it("cada línea apunta a un cliente que existe, sin dos del mismo cliente", () => {
    expect(lineas.length).toBeGreaterThanOrEqual(20);
    const ids = new Set(clientes.map((cliente) => cliente.id));
    for (const linea of lineas) expect(ids.has(linea.clienteId), linea.id).toBe(true);
    expect(new Set(lineas.map((linea) => linea.clienteId)).size).toBe(lineas.length);
    expect(
      lineas.filter((linea) => linea.estado === "SUSPENDIDA").length,
    ).toBeLessThanOrEqual(2);
  });

  it("ninguna línea activa queda rebasada y su plazo es el del cliente", () => {
    for (const linea of lineas) {
      const resumen = resumenDeCredito(linea, cuentas, linea.clienteId, HOY);
      if (linea.estado === "ACTIVA") {
        expect(resumen.semaforo, linea.id).not.toBe("REBASADA");
        expect(resumen.porcentajeDisponible ?? 0).toBeGreaterThanOrEqual(0.15);
      }
      expect(linea.plazoDias).toBe(
        clientes.find((cliente) => cliente.id === linea.clienteId)?.diasCredito,
      );
    }
  });

  it("trae solicitudes de cada estado; las aceptadas apuntan a su línea", () => {
    const cuantas = (estado: string) =>
      solicitudes.filter((s) => s.estado === estado).length;
    expect(solicitudes).toHaveLength(14);
    expect([
      cuantas("BORRADOR"),
      cuantas("PENDIENTE"),
      cuantas("ACEPTADA"),
      cuantas("RECHAZADA"),
    ]).toEqual([5, 3, 4, 2]);
    for (const solicitud of solicitudes.filter((s) => s.estado === "ACEPTADA")) {
      const linea = lineas.find((l) => l.id === solicitud.lineaId);
      expect(linea?.clienteId, solicitud.folio).toBe(solicitud.clienteId);
      expect(linea?.solicitudId).toBe(solicitud.id);
      expect(solicitud.tipo).toBe("AMPLIACION");
    }
  });

  it("cada pendiente trae su validación y su línea sugerida; los nuevos no tienen cliente", () => {
    for (const solicitud of solicitudes.filter((s) => s.estado === "PENDIENTE")) {
      expect(solicitud.validacion, solicitud.folio).toBeDefined();
      expect(solicitud.lineaSugerida, solicitud.folio).toBeDefined();
    }
    const rfcs = new Set(clientes.map((cliente) => cliente.rfc));
    for (const solicitud of solicitudes.filter((s) => s.tipo === "NUEVO")) {
      expect(solicitud.clienteId).toBeUndefined();
      expect(rfcs.has(solicitud.rfc), solicitud.rfc).toBe(false);
    }
    expect(new Set(solicitudes.map((s) => s.folio)).size).toBe(solicitudes.length);
  });

  it("se arma sin errores con distintas fechas y cabe en el presupuesto", () => {
    for (const fecha of FECHAS) {
      expect(semillaLineasDeCredito(fecha).length).toBeLessThanOrEqual(300);
      expect(semillaSolicitudesDeCredito(fecha).length).toBeLessThanOrEqual(300);
    }
  });
});
