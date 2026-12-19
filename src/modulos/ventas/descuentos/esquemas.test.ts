import { describe, expect, it } from "vitest";

import { esquemaSolicitudDeDescuento, type SolicitudFormulario } from "./esquemas";

const PARTIDAS = [
  { cantidad: 4, descripcion: "Cemento" },
  { cantidad: 10, descripcion: "Varilla" },
];

const COMPLETA: SolicitudFormulario = {
  pedidoId: "ped-1",
  partidas: [
    { indice: 0, incluida: true, piezas: 2, porcentaje: 10 },
    { indice: 1, incluida: false, piezas: 1, porcentaje: Number.NaN },
  ],
  motivo: "ULTIMA_PIEZA",
  nota: "",
};

function conPrimera(cambios: Partial<SolicitudFormulario["partidas"][number]>) {
  return {
    ...COMPLETA,
    partidas: [{ ...COMPLETA.partidas[0], ...cambios }, COMPLETA.partidas[1]],
  };
}

/** Los errores por ruta («partidas.0.piezas»), el primero de cada una, o vacío si es válido. */
function erroresDeSolicitud(
  valores: SolicitudFormulario,
  partidas: typeof PARTIDAS,
): Record<string, string> {
  const resultado = esquemaSolicitudDeDescuento(partidas).safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    [...resultado.error.issues].reverse().map((i) => [i.path.join("."), i.message]),
  );
}

describe("esquema de la solicitud de descuento", () => {
  it("acepta una solicitud completa", () => {
    expect(erroresDeSolicitud(COMPLETA, PARTIDAS)).toEqual({});
  });

  it("rechaza porcentaje 41", () => {
    expect(
      erroresDeSolicitud(conPrimera({ porcentaje: 41 }), PARTIDAS)[
        "partidas.0.porcentaje"
      ],
    ).toMatch(/40%/);
  });

  it("rechaza piezas cero o de más", () => {
    expect(
      erroresDeSolicitud(conPrimera({ piezas: 0 }), PARTIDAS)["partidas.0.piezas"],
    ).toMatch(/de 1 a 4/);
    expect(
      erroresDeSolicitud(conPrimera({ piezas: 5 }), PARTIDAS)["partidas.0.piezas"],
    ).toMatch(/de 1 a 4/);
  });

  it("rechaza sin partidas", () => {
    expect(
      erroresDeSolicitud(conPrimera({ incluida: false }), PARTIDAS).partidas,
    ).toMatch(/al menos una/);
  });

  it("rechaza «Otro» sin nota", () => {
    expect(erroresDeSolicitud({ ...COMPLETA, motivo: "OTRO" }, PARTIDAS).nota).toMatch(
      /nota/,
    );
    expect(
      erroresDeSolicitud({ ...COMPLETA, motivo: "OTRO", nota: "Cliente fiel" }, PARTIDAS),
    ).toEqual({});
  });
});
