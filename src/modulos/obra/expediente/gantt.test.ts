import { describe, expect, it } from "vitest";

import type { ActividadCronograma } from "../dominio/tipos";
import { viewModelGantt } from "./gantt";

const MOMENTO = "2026-01-01T09:00:00-06:00";

function actividad(parcial: Partial<ActividadCronograma>): ActividadCronograma {
  return {
    id: "act-1",
    sucursalId: "suc-001",
    proyectoId: "proy-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    fase: "CONSTRUCCION",
    titulo: "Cimentación",
    inicioPlan: "2026-01-05",
    finPlan: "2026-01-14",
    ...parcial,
  };
}

describe("viewModelGantt", () => {
  // Rango del 2026-01-01 al 2026-01-30 (fin exclusivo 2026-01-31): 30 días.
  const actividades = [
    actividad({
      id: "dis",
      fase: "DISENO",
      titulo: "Proyecto ejecutivo",
      inicioPlan: "2026-01-01",
      finPlan: "2026-01-04",
      inicioReal: "2026-01-01",
      finReal: "2026-01-04",
    }),
    actividad({ id: "cim", inicioReal: "2026-01-07" }),
    actividad({
      id: "ent",
      fase: "ENTREGA",
      titulo: "Entrega",
      inicioPlan: "2026-01-21",
      finPlan: "2026-01-30",
    }),
  ];
  const HOY = "2026-01-16";
  const vm = viewModelGantt(actividades, HOY);
  const fila = (id: string) =>
    vm?.grupos.flatMap((g) => g.filas).find((f) => f.id === id);

  it("sin actividades no hay Gantt", () => {
    expect(viewModelGantt([], HOY)).toBeNull();
  });

  it("ubica cada barra en proporción a sus fechas dentro del rango del proyecto", () => {
    expect(vm?.desde).toBe("2026-01-01");
    expect(vm?.hasta).toBe("2026-01-31");
    expect(fila("dis")?.plan).toMatchObject({ inicio: 0, ancho: 4 / 30 });
    expect(fila("cim")?.plan.inicio).toBeCloseTo(4 / 30);
    expect(fila("cim")?.plan.ancho).toBeCloseTo(10 / 30);
    expect((fila("ent")?.plan.inicio ?? 0) + (fila("ent")?.plan.ancho ?? 0)).toBeCloseTo(
      1,
    );
  });

  it("la barra real va del inicio real al fin real o, si sigue en curso, a hoy", () => {
    expect(fila("dis")?.real).toMatchObject({ desde: "2026-01-01", hasta: "2026-01-04" });
    expect(fila("cim")?.real).toMatchObject({ desde: "2026-01-07", hasta: HOY });
    expect(fila("ent")?.real).toBeUndefined();
  });

  it("marca como atrasada una actividad sin fin real cuya fecha planeada ya pasó", () => {
    expect(fila("cim")?.atrasada).toBe(true);
    expect(fila("dis")?.atrasada).toBe(false);
    expect(fila("dis")?.terminada).toBe(true);
    expect(fila("ent")?.atrasada).toBe(false);
  });

  it("devuelve la posición de hoy", () => {
    expect(vm?.hoy).toBeCloseTo(15 / 30);
  });

  it("agrupa por fase en el orden del cronograma", () => {
    expect(vm?.grupos.map((g) => g.fase)).toEqual(["DISENO", "CONSTRUCCION", "ENTREGA"]);
  });

  it("el rango siempre incluye a hoy, aunque caiga fuera de las actividades", () => {
    const despues = viewModelGantt(actividades, "2026-03-01");
    expect(despues?.hasta).toBe("2026-03-02");
    expect(despues?.hoy).toBeLessThan(1);
    expect(despues?.hoy).toBeGreaterThan(0.95);
  });

  it("usa semanas para cronogramas cortos y meses para los largos", () => {
    expect(vm?.escala).toBe("SEMANAS");
    expect(vm?.marcas[0]).toMatchObject({ fecha: "2026-01-05" });
    const largo = viewModelGantt(
      [actividad({ inicioPlan: "2026-01-01", finPlan: "2026-12-31" })],
      HOY,
    );
    expect(largo?.escala).toBe("MESES");
    expect(largo?.marcas.map((m) => m.fecha).slice(0, 2)).toEqual([
      "2026-01-01",
      "2026-02-01",
    ]);
  });
});
