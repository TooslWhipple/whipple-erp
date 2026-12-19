import { describe, expect, it } from "vitest";

import { alertasObligaciones } from "./alertas";
import type { Cumplimiento, Obligacion } from "./dominio/tipos";

const HOY = "2026-12-15";

const obligacion: Obligacion = {
  id: "obl-1",
  creadoEn: "2026-11-01T09:00:00-06:00",
  actualizadoEn: "2026-11-01T09:00:00-06:00",
  nombre: "IVA mensual",
  periodicidad: "MENSUAL",
  diaLimite: 17,
  diasGracia: 0,
  responsableId: "usr-005",
};

function cumplimiento(periodo: string, presentada = true): Cumplimiento {
  return {
    id: `cum-${periodo}`,
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    obligacionId: "obl-1",
    periodo,
    ...(presentada ? { fechaPresentacion: "2026-12-10" } : {}),
  };
}

describe("alertas de obligaciones fiscales", () => {
  it("un periodo en riesgo sale ATENCION; uno atrasado, URGENTE; uno cumplido no sale", () => {
    // Noviembre vence el 17 de diciembre (en riesgo); octubre, el 17 de noviembre (atrasada).
    const alertas = alertasObligaciones([obligacion], [], HOY);
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["contabilidad.obligacion-por-vencer:obl-1:2026-10", "URGENTE"],
      ["contabilidad.obligacion-por-vencer:obl-1:2026-11", "ATENCION"],
    ]);
    expect(alertas[1]).toMatchObject({
      fecha: "2026-12-17",
      ruta: "/contabilidad/cumplimiento",
      permiso: "contabilidad.cumplimiento.ver",
    });
    expect(alertas[0].sucursalId).toBeUndefined();
  });

  it("un periodo cumplido no sale", () => {
    const alertas = alertasObligaciones(
      [obligacion],
      [cumplimiento("2026-10"), cumplimiento("2026-11")],
      HOY,
    );
    expect(alertas).toEqual([]);
  });

  it("un periodo que vence en más de 3 días no sale", () => {
    expect(
      alertasObligaciones([obligacion], [cumplimiento("2026-10")], "2026-12-10"),
    ).toEqual([]);
  });
});
