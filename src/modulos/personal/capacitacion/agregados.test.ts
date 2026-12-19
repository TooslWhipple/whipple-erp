import { describe, expect, it } from "vitest";

import { unCurso, unEmpleado, unaParticipacion } from "../dominio/fixtures";
import { conteoPorEstado, filasDeParticipaciones } from "./agregados";

const HOY = "2026-12-17";

describe("filas de participaciones", () => {
  const filas = filasDeParticipaciones(
    [
      unaParticipacion({
        id: "vieja",
        programadaPara: "2026-10-01",
        resultado: "CUMPLIDA",
      }),
      unaParticipacion({ id: "ayer", programadaPara: "2026-12-16" }),
      unaParticipacion({ id: "hoy", programadaPara: HOY }),
      unaParticipacion({ id: "futura", programadaPara: "2026-12-20" }),
    ],
    [unEmpleado()],
    [unCurso()],
    HOY,
  );

  it("van de la más reciente a la más antigua, con los nombres de empleado y curso", () => {
    expect(filas.map((f) => f.participacion.id)).toEqual([
      "futura",
      "hoy",
      "ayer",
      "vieja",
    ]);
    expect(filas[0]).toMatchObject({
      empleado: "Rosa Treviño Garza",
      numero: "0001",
      curso: "Seguridad e higiene",
    });
  });

  it("se registran las que no tienen resultado y ya llegaron, hoy incluido", () => {
    expect(filas.map((f) => [f.participacion.id, f.estado, f.registrable])).toEqual([
      ["futura", "PROGRAMADA", false],
      ["hoy", "PROGRAMADA", true],
      ["ayer", "POR_REGISTRAR", true],
      ["vieja", "CUMPLIDA", false],
    ]);
  });

  it("cuenta las filas de cada estado", () => {
    expect(conteoPorEstado(filas)).toEqual({
      PROGRAMADA: 2,
      POR_REGISTRAR: 1,
      CUMPLIDA: 1,
      NO_CUMPLIDA: 0,
    });
  });
});
