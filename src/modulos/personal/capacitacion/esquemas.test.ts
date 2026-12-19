import { describe, expect, it } from "vitest";

import { unCurso } from "../dominio/fixtures";
import {
  causaDeFormulario,
  datosDeCurso,
  esquemaCurso,
  esquemaProgramar,
  esquemaResultado,
  formularioDeCurso,
  programarVacio,
  type CursoFormulario,
} from "./esquemas";

function campos(resultado: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) {
  return resultado.success
    ? []
    : (resultado.error?.issues ?? []).map((i) => i.path.join("."));
}

describe("programar una participación", () => {
  it("exige empleado, curso y fecha", () => {
    expect(
      campos(esquemaProgramar.safeParse({ ...programarVacio(""), programadaPara: "" })),
    ).toEqual(["empleadoId", "cursoId", "programadaPara"]);
    expect(
      esquemaProgramar.safeParse({
        empleadoId: "emp-0001",
        cursoId: "cur-0001",
        programadaPara: "2026-12-07",
      }).success,
    ).toBe(true);
  });
});

describe("registrar el resultado", () => {
  it("no cumplida sin causa se rechaza y con causa se acepta", () => {
    expect(
      campos(esquemaResultado.safeParse({ resultado: "NO_CUMPLIDA", causa: "" })),
    ).toEqual(["causa"]);
    const valida = esquemaResultado.safeParse({
      resultado: "NO_CUMPLIDA",
      causa: "REPROGRAMACION",
    });
    expect(valida.success).toBe(true);
    if (valida.success) expect(causaDeFormulario(valida.data)).toBe("REPROGRAMACION");
  });

  it("cumplida con causa se rechaza y sin causa no lleva causa", () => {
    expect(
      campos(esquemaResultado.safeParse({ resultado: "CUMPLIDA", causa: "OTRA" })),
    ).toEqual(["causa"]);
    expect(causaDeFormulario({ resultado: "CUMPLIDA", causa: "" })).toBeUndefined();
  });

  it("la causa debe ser una de las cinco", () => {
    expect(
      esquemaResultado.safeParse({ resultado: "NO_CUMPLIDA", causa: "VACACIONES" })
        .success,
    ).toBe(false);
  });
});

describe("curso", () => {
  const VALIDO: CursoFormulario = {
    clave: "NV-01",
    nombre: "Nuevo curso",
    obligatorio: false,
    vigenciaMeses: 12,
    activo: true,
  };

  it("exige clave y nombre", () => {
    expect(campos(esquemaCurso.safeParse({ ...VALIDO, clave: " ", nombre: "" }))).toEqual(
      ["clave", "nombre"],
    );
  });

  it("rechaza una vigencia en cero, negativa o con decimales", () => {
    for (const vigenciaMeses of [0, -6, 1.5]) {
      expect(campos(esquemaCurso.safeParse({ ...VALIDO, vigenciaMeses }))).toEqual([
        "vigenciaMeses",
      ]);
    }
  });

  it("acepta uno sin vigencia y lo entrega sin vencimiento", () => {
    const resultado = esquemaCurso.safeParse({ ...VALIDO, vigenciaMeses: "" });
    expect(resultado.success).toBe(true);
    if (resultado.success)
      expect(datosDeCurso(resultado.data).vigenciaMeses).toBeUndefined();
  });

  it("la edición arranca con los datos del curso", () => {
    expect(formularioDeCurso(unCurso({ vigenciaMeses: undefined }))).toMatchObject({
      clave: "SH-01",
      vigenciaMeses: "",
    });
    expect(formularioDeCurso(undefined)).toMatchObject({
      activo: true,
      vigenciaMeses: "",
    });
  });
});
