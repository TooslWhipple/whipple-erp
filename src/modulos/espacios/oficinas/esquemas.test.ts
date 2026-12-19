import { describe, expect, it } from "vitest";

import { espacio, tarifa } from "../dominio/fixtures";
import { problemasDePublicacion } from "../dominio/oficinas";
import {
  ESPACIO_VACIO,
  contratoVacio,
  entradaDeEspacio,
  esquemaContrato,
  esquemaEspacio,
  valoresDeEspacio,
} from "./esquemas";

const HOY = "2026-12-07";

function mensajes(resultado: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) {
  return resultado.success ? [] : (resultado.error?.issues.map((i) => i.message) ?? []);
}

describe("borrador de un espacio", () => {
  it("exige solo sede, piso, lugar y nombre", () => {
    expect(mensajes(esquemaEspacio.safeParse(ESPACIO_VACIO))).toEqual([
      "Elige la sede.",
      "Elige el piso.",
      "Elige un lugar libre del plano.",
      "Escribe el nombre o número del espacio.",
    ]);
    const minimo = {
      ...ESPACIO_VACIO,
      sedeId: "sed-0001",
      pisoId: "sed-0001-p1",
      lugarId: "l7",
      nombre: "Oficina 107",
    };
    expect(esquemaEspacio.safeParse(minimo).success).toBe(true);
  });

  it("rechaza capacidad o superficie negativas", () => {
    const valores = {
      ...valoresDeEspacio(espacio()),
      capacidad: -1,
      superficieM2: -2,
    };
    expect(mensajes(esquemaEspacio.safeParse(valores))).toEqual([
      "La capacidad no puede ser negativa.",
      "La superficie no puede ser negativa.",
    ]);
  });
});

describe("publicar un espacio", () => {
  const base = espacio();

  it("exige capacidad, superficie y foto con la regla del servicio", () => {
    const valores = { ...valoresDeEspacio(base), capacidad: 0, superficieM2: 0 };
    expect(
      problemasDePublicacion(
        { ...entradaDeEspacio(valores, []), estado: "BORRADOR" },
        tarifa(),
      ),
    ).toEqual([
      "La capacidad debe ser mayor que cero.",
      "La superficie debe ser mayor que cero.",
      "Sube al menos una foto.",
    ]);
  });

  it("los valores de un espacio vuelven a armar el mismo espacio", () => {
    const { id, sucursalId, creadoEn, actualizadoEn, estado } = base;
    expect({
      ...entradaDeEspacio(valoresDeEspacio(base), base.fotos),
      id,
      sucursalId,
      creadoEn,
      actualizadoEn,
      estado,
    }).toEqual(base);
  });
});

describe("contrato de oficina", () => {
  const esquema = esquemaContrato(HOY);
  const valores = { ...contratoVacio(HOY), clienteId: "cli-0005" };

  it("el plazo va de 6 a 36 meses", () => {
    expect(esquema.safeParse({ ...valores, plazoMeses: 6 }).success).toBe(true);
    expect(esquema.safeParse({ ...valores, plazoMeses: 36 }).success).toBe(true);
    expect(mensajes(esquema.safeParse({ ...valores, plazoMeses: 5 }))).toEqual([
      "El plazo va de 6 a 36 meses.",
    ]);
    expect(mensajes(esquema.safeParse({ ...valores, plazoMeses: 37 }))).toEqual([
      "El plazo va de 6 a 36 meses.",
    ]);
  });

  it("exige el cliente y un inicio desde hoy", () => {
    expect(
      mensajes(esquema.safeParse({ ...valores, clienteId: "", inicio: "2026-12-06" })),
    ).toEqual(["Elige el cliente.", "El contrato no puede empezar antes de hoy."]);
  });
});
