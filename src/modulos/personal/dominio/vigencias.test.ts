import { describe, expect, it } from "vitest";

import { sumarDias, sumarMeses } from "@/nucleo/fechas";

import { unCurso, unEmpleado, unaParticipacion } from "./fixtures";
import type { Curso, Participacion } from "./tipos";
import {
  certificacionesPorVencer,
  coberturaDeEmpleado,
  completosDelCurso,
  coberturaObligatoria,
  estadoDeVigencia,
  situacionDeEmpleado,
  ultimaCumplida,
  venceEl,
} from "./vigencias";

const HOY = "2026-12-17";

function cumplida(parcial: Partial<Participacion>): Participacion {
  return unaParticipacion({ resultado: "CUMPLIDA", ...parcial });
}

/** Seis obligatorios: cinco certificaciones de 12 meses y uno sin vigencia. */
const OBLIGATORIOS: Curso[] = [
  ...[1, 2, 3, 4, 5].map((n) => unCurso({ id: `cur-${n}`, clave: `C-${n}` })),
  unCurso({ id: "cur-6", clave: "C-6", vigenciaMeses: undefined }),
];

describe("vigencia de una certificación", () => {
  it("vence a los meses de vigencia de su fecha programada; sin vigencia no vence", () => {
    expect(venceEl(unCurso(), { programadaPara: "2026-01-31" })).toBe("2027-01-31");
    expect(venceEl(unCurso({ vigenciaMeses: 1 }), { programadaPara: "2026-01-31" })).toBe(
      "2026-02-28",
    );
    expect(venceEl(unCurso({ vigenciaMeses: undefined }), { programadaPara: HOY })).toBe(
      undefined,
    );
  });

  it("vence hoy es «por vencer», a 30 días también, a 31 «vigente» y ayer «vencida»", () => {
    expect(estadoDeVigencia(HOY, HOY)).toBe("POR_VENCER");
    expect(estadoDeVigencia(sumarDias(HOY, 30), HOY)).toBe("POR_VENCER");
    expect(estadoDeVigencia(sumarDias(HOY, 31), HOY)).toBe("VIGENTE");
    expect(estadoDeVigencia(sumarDias(HOY, -1), HOY)).toBe("VENCIDA");
    expect(estadoDeVigencia(undefined, HOY)).toBe("SIN_VIGENCIA");
  });

  it("la última cumplida es la más reciente aunque haya una no cumplida posterior", () => {
    const vieja = cumplida({ id: "p1", programadaPara: "2025-06-01" });
    const reciente = cumplida({ id: "p2", programadaPara: "2026-03-01" });
    const fallida = unaParticipacion({
      id: "p3",
      programadaPara: "2026-11-01",
      resultado: "NO_CUMPLIDA",
      causa: "REPROGRAMACION",
    });
    expect(ultimaCumplida([vieja, reciente, fallida], "emp-1", "cur-1")).toBe(reciente);
    expect(ultimaCumplida([fallida], "emp-1", "cur-1")).toBeUndefined();
  });
});

describe("situación de un empleado", () => {
  const empleado = unEmpleado();

  it("cumplida hace 11 meses y medio sale «por vencer» y cuenta como completa", () => {
    const participaciones = [
      cumplida({ programadaPara: sumarDias(sumarMeses(HOY, -12), 15) }),
    ];
    const [situacion] = situacionDeEmpleado(empleado, [unCurso()], participaciones, HOY);
    expect(situacion.estado).toBe("POR_VENCER");
    expect(coberturaObligatoria([empleado], [unCurso()], participaciones, HOY)).toEqual({
      obligatorias: 1,
      completas: 1,
    });
  });

  it("cumplida hace 13 meses sale «vencida» y no cuenta", () => {
    const participaciones = [cumplida({ programadaPara: sumarMeses(HOY, -13) })];
    const [situacion] = situacionDeEmpleado(empleado, [unCurso()], participaciones, HOY);
    expect(situacion.estado).toBe("VENCIDA");
    expect(
      coberturaObligatoria([empleado], [unCurso()], participaciones, HOY).completas,
    ).toBe(0);
  });

  it("un curso sin vigencia cumplido hace tres años sigue completo", () => {
    const curso = unCurso({ vigenciaMeses: undefined });
    const [situacion] = situacionDeEmpleado(
      empleado,
      [curso],
      [cumplida({ programadaPara: sumarMeses(HOY, -36) })],
      HOY,
    );
    expect(situacion).toEqual({ curso, estado: "COMPLETA", vence: undefined });
  });

  it("sin ninguna cumplida está pendiente", () => {
    const [situacion] = situacionDeEmpleado(empleado, [unCurso()], [], HOY);
    expect(situacion.estado).toBe("PENDIENTE");
  });
});

describe("cobertura obligatoria", () => {
  it("con 3 activos y 6 obligatorios hay 18; una baja y un optativo no suman", () => {
    const empleados = [
      unEmpleado({ id: "a" }),
      unEmpleado({ id: "b" }),
      unEmpleado({ id: "c" }),
      unEmpleado({ id: "d", activo: false }),
    ];
    const cursos = [
      ...OBLIGATORIOS,
      unCurso({ id: "cur-7", obligatorio: false }),
      unCurso({ id: "cur-8", activo: false }),
    ];
    const participaciones = [
      cumplida({
        id: "p1",
        empleadoId: "a",
        cursoId: "cur-1",
        programadaPara: "2026-10-01",
      }),
      cumplida({
        id: "p2",
        empleadoId: "a",
        cursoId: "cur-7",
        programadaPara: "2026-10-01",
      }),
      cumplida({
        id: "p3",
        empleadoId: "d",
        cursoId: "cur-1",
        programadaPara: "2026-10-01",
      }),
      cumplida({
        id: "p4",
        empleadoId: "b",
        cursoId: "cur-6",
        programadaPara: "2020-01-01",
      }),
    ];
    expect(coberturaObligatoria(empleados, cursos, participaciones, HOY)).toEqual({
      obligatorias: 18,
      completas: 2,
    });
  });
});

describe("certificaciones por vencer", () => {
  it("lista las por vencer y vencidas de activos, también de optativos, de la más vencida a la más lejana", () => {
    const optativo = unCurso({ id: "cur-opt", obligatorio: false, vigenciaMeses: 24 });
    const sinVigencia = unCurso({ id: "cur-sv", vigenciaMeses: undefined });
    const empleados = [
      unEmpleado({ id: "a" }),
      unEmpleado({ id: "baja", activo: false }),
    ];
    const participaciones = [
      cumplida({
        id: "p1",
        empleadoId: "a",
        programadaPara: sumarDias(sumarMeses(HOY, -12), 10),
      }),
      cumplida({
        id: "p2",
        empleadoId: "a",
        cursoId: "cur-opt",
        programadaPara: sumarDias(sumarMeses(HOY, -24), -3),
      }),
      cumplida({
        id: "p3",
        empleadoId: "a",
        cursoId: "cur-sv",
        programadaPara: "2020-01-01",
      }),
      cumplida({ id: "p4", empleadoId: "baja", programadaPara: sumarMeses(HOY, -13) }),
    ];
    const lista = certificacionesPorVencer(
      empleados,
      [unCurso(), optativo, sinVigencia],
      participaciones,
      HOY,
    );
    expect(lista.map((c) => [c.participacion.id, c.estado, c.dias])).toEqual([
      ["p2", "VENCIDA", -3],
      ["p1", "POR_VENCER", 10],
    ]);
  });
});

describe("cobertura por curso y por empleado", () => {
  it("cuenta a los activos con el curso completo o por vencer, también en un optativo", () => {
    const optativo = unCurso({ id: "cur-opt", obligatorio: false });
    const empleados = [
      unEmpleado({ id: "a" }),
      unEmpleado({ id: "b" }),
      unEmpleado({ id: "baja", activo: false }),
    ];
    const participaciones = [
      cumplida({
        id: "p1",
        empleadoId: "a",
        cursoId: "cur-opt",
        programadaPara: "2026-10-01",
      }),
      cumplida({
        id: "p2",
        empleadoId: "b",
        cursoId: "cur-opt",
        programadaPara: sumarMeses(HOY, -13),
      }),
      cumplida({
        id: "p3",
        empleadoId: "baja",
        cursoId: "cur-opt",
        programadaPara: "2026-10-01",
      }),
    ];
    expect(completosDelCurso(optativo, empleados, participaciones, HOY)).toBe(1);
  });

  it("completa con todo cumplido, con vencidas si alguna venció y si no, incompleta", () => {
    const empleado = unEmpleado();
    const cursos = [unCurso(), unCurso({ id: "cur-2", clave: "C-2" })];
    const situacion = (participaciones: Participacion[]) =>
      coberturaDeEmpleado(situacionDeEmpleado(empleado, cursos, participaciones, HOY));
    const vigente = (cursoId: string) =>
      cumplida({ id: `v-${cursoId}`, cursoId, programadaPara: "2026-10-01" });
    expect(situacion([vigente("cur-1"), vigente("cur-2")])).toBe("COMPLETA");
    expect(situacion([vigente("cur-1")])).toBe("INCOMPLETA");
    expect(
      situacion([
        vigente("cur-1"),
        cumplida({ id: "x", cursoId: "cur-2", programadaPara: sumarMeses(HOY, -13) }),
      ]),
    ).toBe("CON_VENCIDAS");
  });
});
