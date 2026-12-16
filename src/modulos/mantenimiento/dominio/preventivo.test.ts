import { describe, expect, it } from "vitest";

import { crearOrden, crearPlan } from "./fixtures";
import {
  fechaDePreventivo,
  normalizarMeses,
  ordenDePlan,
  planesPorGenerar,
} from "./preventivo";

describe("órdenes que toca generar en un mes", () => {
  const planes = [
    crearPlan({ id: "ppv-1", meses: [3, 9] }),
    crearPlan({ id: "ppv-2", meses: [9] }),
    crearPlan({ id: "ppv-3", meses: [9], activo: false }),
    crearPlan({ id: "ppv-4", meses: [4] }),
    crearPlan({ id: "ppv-5", meses: [] }),
  ];

  it("los planes activos que tocan en el mes y aún no tienen orden de ese mes", () => {
    const ordenes = [
      crearOrden({ planId: "ppv-2", fechaProgramada: "2026-09-10" }),
      crearOrden({ planId: "ppv-1", fechaProgramada: "2026-03-10" }),
    ];
    expect(planesPorGenerar(planes, ordenes, "2026-09-04").map((p) => p.id)).toEqual([
      "ppv-1",
    ]);
  });

  it("una orden cancelada del mes también cuenta: no se vuelve a generar", () => {
    const ordenes = [
      crearOrden({
        planId: "ppv-1",
        fechaProgramada: "2026-09-10",
        estatus: "CANCELADA",
      }),
      crearOrden({ planId: "ppv-2", fechaProgramada: "2026-09-12" }),
    ];
    expect(planesPorGenerar(planes, ordenes, "2026-09-20")).toEqual([]);
  });

  it("un plan sin meses nunca genera", () => {
    for (const hoy of ["2026-01-15", "2026-06-15", "2026-12-15"]) {
      expect(planesPorGenerar(planes, [], hoy).map((p) => p.id)).not.toContain("ppv-5");
    }
  });

  it("la fecha es el día 10 del mes o, si ya pasó, hoy", () => {
    expect(fechaDePreventivo("2026-09-04")).toBe("2026-09-10");
    expect(fechaDePreventivo("2026-09-10")).toBe("2026-09-10");
    expect(fechaDePreventivo("2026-09-21")).toBe("2026-09-21");
  });

  it("la orden del plan es una preventiva programada con su costo y su recurso", () => {
    const plan = crearPlan({ proveedorId: "prv-0001", activoId: "act-1" });
    expect(ordenDePlan(plan, "Clima del edificio", "2026-03-02")).toMatchObject({
      centroId: "cmt-1",
      activoId: "act-1",
      equipo: "Clima del edificio",
      tipo: "PREVENTIVO",
      estatus: "PROGRAMADA",
      proveedorId: "prv-0001",
      fechaProgramada: "2026-03-10",
      costoEstimado: 4_000,
      planId: "ppv-1",
    });
  });

  it("normaliza los meses de un plan y rechaza los que no existen", () => {
    expect(normalizarMeses([9, 3, 9])).toEqual([3, 9]);
    expect(normalizarMeses([0, 3])).toBeNull();
    expect(normalizarMeses([13])).toBeNull();
  });
});
