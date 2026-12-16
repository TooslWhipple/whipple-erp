import { describe, expect, it } from "vitest";

import { crearOrden, crearPlan } from "../dominio/fixtures";
import type { CentroDeMantenimiento } from "../dominio/tipos";
import { costoDelPrograma, matrizDelPrograma } from "./agregados-programa";

const HOY = "2026-12-13";
const centro: CentroDeMantenimiento = {
  id: "cmt-1",
  sucursalId: "suc-001",
  creadoEn: "2026-01-01T09:00:00-06:00",
  actualizadoEn: "2026-01-01T09:00:00-06:00",
  nombre: "Centro",
  tipo: "GENERAL",
};

describe("matriz del programa preventivo", () => {
  const planes = [
    crearPlan({ id: "ppv-1", titulo: "A", meses: [3, 9] }),
    crearPlan({ id: "ppv-2", titulo: "B", meses: [] }),
    crearPlan({ id: "ppv-3", titulo: "C", meses: [9], activo: false }),
  ];
  const ordenes = [
    crearOrden({ planId: "ppv-1", fechaProgramada: "2026-03-10", estatus: "FINALIZADA" }),
    crearOrden({ planId: "ppv-1", fechaProgramada: "2025-09-10" }),
  ];
  const filas = matrizDelPrograma(planes, [centro], ordenes, 2026, HOY);

  it("un plan con marzo y septiembre aparece en esas dos columnas y un plan sin meses no aparece en ninguna", () => {
    const [conMeses, sinMeses] = filas;
    expect([conMeses.plan.id, sinMeses.plan.id]).toEqual(["ppv-1", "ppv-2"]);
    for (let mes = 1; mes <= 12; mes++) {
      expect(conMeses.meses[mes - 1].toca, `mes ${mes}`).toBe(mes === 3 || mes === 9);
      expect(sinMeses.meses[mes - 1].toca, `mes ${mes}`).toBe(false);
    }
  });

  it("marca el estado de la orden del mes, solo del año elegido", () => {
    const meses = filas[0].meses;
    expect(meses[2]).toEqual({ mes: 3, toca: true, estado: "FINALIZADA" });
    expect(meses[8]).toEqual({ mes: 9, toca: true });
  });

  it("el costo del año cuenta solo los planes activos por sus meses", () => {
    expect(costoDelPrograma(filas)).toBe(4_000 * 2);
  });
});
