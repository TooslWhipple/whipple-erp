import { describe, expect, it } from "vitest";

import { crearActivo, crearIngreso, crearSede, crearTipo } from "../dominio/fixtures";
import { filasDeTaller } from "../dominio/talleres";
import { TODOS } from "../dominio/tipos";
import {
  sedesDeZona,
  talleresConConteo,
  vistaDeTaller,
  zonasDeTalleres,
} from "./agregados";

const HOY = "2026-12-13";

describe("vista de un taller", () => {
  const activos = [
    crearActivo({ id: "a1", estatus: "EN_TALLER" }),
    crearActivo({ id: "a2", estatus: "DIAGNOSTICADO" }),
    crearActivo({ id: "a3", estatus: "POR_DIAGNOSTICAR" }),
    crearActivo({ id: "a4", estatus: "POR_DIAGNOSTICAR" }),
  ];
  const ingresos = [
    crearIngreso({ id: "i1", activoId: "a1", fechaEntrada: "2026-12-03" }),
    crearIngreso({ id: "i2", activoId: "a2", fechaEntrada: "2026-11-03" }),
    crearIngreso({ id: "i3", activoId: "a3", fechaEntrada: "2026-10-04" }),
    crearIngreso({
      id: "i4",
      activoId: "a4",
      fechaEntrada: "2026-12-12",
      sedeId: "sed-2",
    }),
  ];
  const filas = filasDeTaller(activos, ingresos, [], HOY);

  it("un taller con equipos a 10, 40 y 70 días da antigüedad promedio 40, más de 30 = 2 y más de 60 = 1", () => {
    const { resumen, entradas, porTipo } = vistaDeTaller(
      "sed-t",
      filas,
      ingresos,
      [crearTipo()],
      HOY,
    );
    expect(resumen).toMatchObject({
      equipos: 3,
      antiguedadPromedio: 40,
      mas30: 2,
      mas60: 1,
      riesgoDiario: 3_000,
    });
    expect(entradas).toHaveLength(12);
    expect(entradas.reduce((suma, e) => suma + e.entradas, 0)).toBe(3);
    expect(porTipo).toEqual([
      { tipo: crearTipo(), total: 3, porDiagnosticar: 1, enMantenimiento: 2 },
    ]);
  });

  it("cada taller con su conteo y el filtro por zona", () => {
    const sedes = [
      crearSede(),
      crearSede({ id: "sed-2", nombre: "Taller 2", zona: "Sur" }),
      crearSede({ id: "sed-a", nombre: "Almacén", tipo: "ALMACEN", zona: "Centro" }),
    ];
    expect(talleresConConteo(sedes, filas).map((t) => [t.sede.id, t.equipos])).toEqual([
      ["sed-t", 3],
      ["sed-2", 1],
    ]);
    expect(zonasDeTalleres(sedes)).toEqual(["Norte", "Sur"]);
    expect(sedesDeZona(sedes, "Sur").map((s) => s.id)).toEqual(["sed-2"]);
    expect(sedesDeZona(sedes, TODOS)).toHaveLength(3);
  });
});
