import { describe, expect, it } from "vitest";

import {
  causaPrincipal,
  cumplimientoPorDepartamento,
  cumplimientoPorMes,
  cumplimientoPorZona,
  estadoDeParticipacion,
  nivelDeCumplimiento,
  participacionesDelPeriodo,
  resumenDeCumplimiento,
  tendencia,
} from "./cumplimiento";
import { unEmpleado, unaParticipacion } from "./fixtures";
import type { CausaDeIncumplimiento, Participacion } from "./tipos";

const HOY = "2026-12-17";

let consecutivo = 0;

function participacion(parcial: Partial<Participacion>): Participacion {
  consecutivo += 1;
  return unaParticipacion({ id: `par-${consecutivo}`, ...parcial });
}

function varias(cuantas: number, parcial: Partial<Participacion>): Participacion[] {
  return Array.from({ length: cuantas }, () => participacion(parcial));
}

function noCumplidas(
  causa: CausaDeIncumplimiento,
  cuantas: number,
  fecha = "2026-11-10",
) {
  return varias(cuantas, { resultado: "NO_CUMPLIDA", causa, programadaPara: fecha });
}

describe("estado de una participación", () => {
  it("sin resultado es «por registrar» si ya pasó y «programada» si es de hoy o futura", () => {
    expect(estadoDeParticipacion({ programadaPara: "2026-12-16" }, HOY)).toBe(
      "POR_REGISTRAR",
    );
    expect(estadoDeParticipacion({ programadaPara: HOY }, HOY)).toBe("PROGRAMADA");
    expect(estadoDeParticipacion({ programadaPara: "2026-12-18" }, HOY)).toBe(
      "PROGRAMADA",
    );
    expect(
      estadoDeParticipacion({ programadaPara: "2026-12-01", resultado: "CUMPLIDA" }, HOY),
    ).toBe("CUMPLIDA");
  });
});

describe("resumen de cumplimiento", () => {
  it("con 8 cumplidas y 2 no cumplidas es 80 %, y lo programado y por registrar no entran al denominador", () => {
    const resumen = resumenDeCumplimiento(
      [
        ...varias(8, { resultado: "CUMPLIDA", programadaPara: "2026-11-02" }),
        ...noCumplidas("REPROGRAMACION", 2),
        participacion({ programadaPara: "2027-01-10" }),
        participacion({ programadaPara: "2026-12-10" }),
      ],
      HOY,
    );
    expect(resumen).toEqual({
      total: 12,
      cumplidas: 8,
      noCumplidas: 2,
      porRegistrar: 1,
      programadas: 1,
      porcentaje: 0.8,
    });
  });

  it("con cero resueltas el porcentaje es null y el nivel «SIN_DATO»", () => {
    const resumen = resumenDeCumplimiento(
      [participacion({ programadaPara: "2026-12-10" })],
      HOY,
    );
    expect(resumen.porcentaje).toBeNull();
    expect(nivelDeCumplimiento(resumen.porcentaje)).toBe("SIN_DATO");
  });
});

describe("causa principal", () => {
  it("de tres reprogramaciones y una incapacidad es «REPROGRAMACION»", () => {
    expect(
      causaPrincipal([
        ...noCumplidas("REPROGRAMACION", 3),
        ...noCumplidas("INCAPACIDAD_O_PERMISO", 1),
      ]),
    ).toBe("REPROGRAMACION");
  });

  it("en empate gana la primera de CAUSAS", () => {
    expect(
      causaPrincipal([
        ...noCumplidas("SIN_AVISO", 2),
        ...noCumplidas("CARGA_DE_TRABAJO", 2),
      ]),
    ).toBe("CARGA_DE_TRABAJO");
  });

  it("sin no cumplidas no hay causa", () => {
    expect(causaPrincipal(varias(2, { resultado: "CUMPLIDA" }))).toBeUndefined();
  });
});

describe("por departamento y por zona", () => {
  const empleados = [
    unEmpleado({ id: "a", departamento: "Administración", zona: "Norte" }),
    unEmpleado({ id: "b", departamento: "ADMINISTRACION", zona: "Sur" }),
    unEmpleado({ id: "c", departamento: "Obra", zona: "Norte" }),
    unEmpleado({ id: "d", departamento: "Ventas", zona: "Sur" }),
  ];
  const participaciones = [
    participacion({ empleadoId: "a", resultado: "CUMPLIDA" }),
    participacion({ empleadoId: "b", resultado: "CUMPLIDA" }),
    participacion({ empleadoId: "b", resultado: "NO_CUMPLIDA", causa: "OTRA" }),
    participacion({ empleadoId: "c", resultado: "NO_CUMPLIDA", causa: "OTRA" }),
    participacion({ empleadoId: "c", resultado: "CUMPLIDA" }),
    participacion({ empleadoId: "c", resultado: "NO_CUMPLIDA", causa: "OTRA" }),
    participacion({ empleadoId: "d", programadaPara: "2026-12-10" }),
  ];

  it("el de menor cumplimiento sale primero, el sin resultados al final y «Administración» suma sus variantes", () => {
    const filas = cumplimientoPorDepartamento(participaciones, empleados);
    expect(filas.map((f) => [f.nombre, f.total, f.porcentaje])).toEqual([
      ["Obra", 3, 1 / 3],
      ["Administración", 3, 2 / 3],
      ["Ventas", 1, null],
    ]);
  });

  it("por zona agrupa con el mismo criterio", () => {
    const filas = cumplimientoPorZona(participaciones, empleados);
    expect(filas.map((f) => [f.nombre, f.cumplidas, f.noCumplidas])).toEqual([
      ["Norte", 2, 2],
      ["Sur", 1, 1],
    ]);
  });
});

describe("nivel de cumplimiento", () => {
  it("69 % es «ROJO» y 70 % es «OK»", () => {
    expect(nivelDeCumplimiento(0.69)).toBe("ROJO");
    expect(nivelDeCumplimiento(7 / 10)).toBe("OK");
  });
});

function mes(fecha: string, cumplidas: number, no: number): Participacion[] {
  return [
    ...varias(cumplidas, { resultado: "CUMPLIDA", programadaPara: fecha }),
    ...noCumplidas("REPROGRAMACION", no, fecha),
  ];
}

describe("tendencia", () => {
  it("un mes de 68 % tras uno de 72 % da 0.68 con −0.04", () => {
    const resultado = tendencia(
      [...mes("2026-10-05", 18, 7), ...mes("2026-11-05", 17, 8), ...mes(HOY, 1, 0)],
      HOY,
    );
    expect(resultado?.mes).toBe("2026-11");
    expect(resultado?.porcentaje).toBeCloseTo(0.68);
    expect(resultado?.diferencia).toBeCloseTo(-0.04);
  });

  it("sin ningún mes completo con resultados es null", () => {
    expect(tendencia([participacion({ programadaPara: "2026-11-05" })], HOY)).toBeNull();
    expect(tendencia(mes(HOY, 3, 1), HOY)).toBeNull();
  });

  it("sin resultados en el mes anterior la diferencia es null", () => {
    expect(tendencia(mes("2026-11-05", 3, 1), HOY)).toEqual({
      mes: "2026-11",
      porcentaje: 0.75,
      diferencia: null,
    });
  });
});

describe("periodo de cumplimiento", () => {
  it("deja fuera lo anterior a seis meses y aparte lo futuro", () => {
    const vieja = participacion({ programadaPara: "2026-06-30" });
    const primera = participacion({ programadaPara: "2026-07-01" });
    const deHoy = participacion({ programadaPara: HOY });
    const futura = participacion({ programadaPara: "2026-12-18" });
    const { delPeriodo, futuras } = participacionesDelPeriodo(
      [vieja, primera, deHoy, futura],
      HOY,
    );
    expect(delPeriodo).toEqual([primera, deHoy]);
    expect(futuras).toEqual([futura]);
  });

  it("por mes trae los seis meses aunque estén vacíos", () => {
    const filas = cumplimientoPorMes(mes("2026-09-10", 2, 2), HOY);
    expect(filas.map((f) => f.mes)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(filas[2]).toEqual({
      mes: "2026-09",
      cumplidas: 2,
      noCumplidas: 2,
      porcentaje: 0.5,
    });
    expect(filas[0].porcentaje).toBeNull();
  });
});
