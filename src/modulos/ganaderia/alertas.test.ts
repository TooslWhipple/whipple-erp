import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";

import { alertasDeFases, alertasDeGanaderia } from "./alertas";
import { unCiclo } from "./dominio/fixtures";
import type { Corral } from "./dominio/tipos";

const HOY = "2026-12-07";

const CORRAL: Corral = {
  id: "crl-1",
  sucursalId: "suc-001",
  creadoEn: "2026-01-01T09:00:00-06:00",
  actualizadoEn: "2026-01-01T09:00:00-06:00",
  clave: "104-A",
  capacidad: 200,
  responsableDeTurno: "Héctor Lozano",
};

/** Un ciclo que va en el día `dia` hoy. */
function enElDia(dia: number, parcial: Parameters<typeof unCiclo>[0] = {}) {
  return unCiclo({ inicio: sumarDias(HOY, -dia), ...parcial });
}

describe("alertas de cambio de fórmula atrasado", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("un pendiente de dos días es ATENCION con la fecha del plan y uno de cinco es URGENTE", () => {
    const alertas = alertasDeFases(
      [enElDia(16, { id: "a" }), enElDia(19, { id: "b", sucursalId: "suc-002" })],
      [CORRAL],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad, a.fecha, a.sucursalId])).toEqual([
      ["ganaderia.fase-atrasada:a:DESARROLLO", "ATENCION", sumarDias(HOY, -2), "suc-001"],
      ["ganaderia.fase-atrasada:b:DESARROLLO", "URGENTE", sumarDias(HOY, -5), "suc-002"],
    ]);
    expect(alertas[0]).toMatchObject({
      regla: "ganaderia.fase-atrasada",
      etiquetaRegla: "Cambios de fórmula atrasados",
      ruta: "/ganaderia/alimentacion",
      permiso: "ganaderia.alimentacion.ver",
    });
    expect(alertas[0].titulo).toContain("104-A");
    expect(alertas[0].detalle).toContain("2 días vencidos");
    expect(alertas[0].detalle).toContain("Héctor Lozano");
  });

  it("un cambio a tiempo no alerta y uno hecho con dos días de retraso tampoco", () => {
    const aTiempo = enElDia(30);
    const tarde = enElDia(30, { id: "t" });
    expect(
      alertasDeFases(
        [
          {
            ...aTiempo,
            cambiosDeFase: [
              {
                fase: "DESARROLLO",
                fecha: sumarDias(aTiempo.inicio, 14),
                responsable: "Ana",
              },
            ],
          },
          {
            ...tarde,
            cambiosDeFase: [
              {
                fase: "DESARROLLO",
                fecha: sumarDias(tarde.inicio, 16),
                responsable: "Ana",
              },
            ],
          },
        ],
        [CORRAL],
        HOY,
      ),
    ).toEqual([]);
  });

  it("un ciclo con el primer cambio pendiente en el día 80 da una sola alerta", () => {
    expect(alertasDeFases([enElDia(80)], [CORRAL], HOY)).toHaveLength(1);
  });

  it("un ciclo cerrado no alerta", () => {
    expect(alertasDeFases([enElDia(80, { estado: "CERRADO" })], [CORRAL], HOY)).toEqual(
      [],
    );
  });

  it("con las semillas hay al menos una de cada severidad y los ids no se repiten", async () => {
    const alertas = await alertasDeGanaderia();
    expect(alertas.some((a) => a.severidad === "ATENCION")).toBe(true);
    expect(alertas.some((a) => a.severidad === "URGENTE")).toBe(true);
    expect(new Set(alertas.map((a) => a.id)).size).toBe(alertas.length);
  });
});
