import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias, sumarMeses } from "@/nucleo/fechas";

import { alertasDePersonal, alertasDeVigencia } from "./alertas";
import { unCurso, unEmpleado, unaParticipacion } from "./dominio/fixtures";

const HOY = "2026-12-07";

/** Cumplida para vencer en `dias` días con un curso de 12 meses. */
function venceEn(dias: number, parcial: Parameters<typeof unaParticipacion>[0] = {}) {
  return unaParticipacion({
    resultado: "CUMPLIDA",
    programadaPara: sumarMeses(sumarDias(HOY, dias), -12),
    ...parcial,
  });
}

describe("alertas de vigencia de certificaciones", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("a 10 días es ATENCION y vencida hace 5 días es URGENTE, con su ruta, permiso y sucursal", () => {
    const empleados = [
      unEmpleado({ id: "a", nombre: "Rosa" }),
      unEmpleado({ id: "b", nombre: "Iván", sucursalId: "suc-002" }),
    ];
    const alertas = alertasDeVigencia(
      empleados,
      [unCurso()],
      [
        venceEn(10, { id: "p1", empleadoId: "a" }),
        venceEn(-5, { id: "p2", empleadoId: "b" }),
      ],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad, a.sucursalId, a.fecha])).toEqual([
      ["personal.certificacion-por-vencer:p2", "URGENTE", "suc-002", sumarDias(HOY, -5)],
      ["personal.certificacion-por-vencer:p1", "ATENCION", "suc-001", sumarDias(HOY, 10)],
    ]);
    for (const alerta of alertas) {
      expect(alerta.regla).toBe("personal.certificacion-por-vencer");
      expect(alerta.etiquetaRegla).toBe("Certificaciones por vencer");
      expect(alerta.modulo).toBe("personal");
      expect(alerta.ruta).toBe("/personal/capacitacion");
      expect(alerta.permiso).toBe("personal.capacitacion.ver");
    }
    expect(alertas[0].titulo).toBe("Seguridad e higiene de Iván");
    expect(alertas[0].detalle).toContain("hace 5 días");
    expect(alertas[1].detalle).toContain("en 10 días");
  });

  it("una vigente a 90 días, un curso sin vigencia y un empleado dado de baja no dan alerta", () => {
    const alertas = alertasDeVigencia(
      [unEmpleado({ id: "a" }), unEmpleado({ id: "baja", activo: false })],
      [unCurso(), unCurso({ id: "cur-sv", vigenciaMeses: undefined })],
      [
        venceEn(90, { id: "p1", empleadoId: "a" }),
        unaParticipacion({
          id: "p2",
          empleadoId: "a",
          cursoId: "cur-sv",
          resultado: "CUMPLIDA",
          programadaPara: "2020-01-01",
        }),
        venceEn(-5, { id: "p3", empleadoId: "baja" }),
      ],
      HOY,
    );
    expect(alertas).toEqual([]);
  });

  it("con las semillas hay al menos tres ATENCION y una URGENTE, sin ids repetidos", async () => {
    const alertas = await alertasDePersonal();
    expect(
      alertas.filter((a) => a.severidad === "ATENCION").length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      alertas.filter((a) => a.severidad === "URGENTE").length,
    ).toBeGreaterThanOrEqual(1);
    expect(new Set(alertas.map((a) => a.id)).size).toBe(alertas.length);
  });
});
