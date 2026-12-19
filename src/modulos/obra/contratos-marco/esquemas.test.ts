import { describe, expect, it } from "vitest";

import {
  contratoVacio,
  entradaDeContrato,
  esquemaContrato,
  type ContratoFormulario,
} from "./esquemas";

const COMPLETO: ContratoFormulario = {
  clienteId: "cli-0001",
  titulo: "Suministro anual",
  vigenciaInicio: "2026-12-01",
  vigenciaFin: "2027-05-31",
  montoMaximo: 250_000,
  notas: "",
  partidas: [
    { productoId: "prod-0001", precioPactado: 125.5 },
    { productoId: "prod-0002", precioPactado: 980 },
  ],
};

/** El primer error de cada ruta, como lo pinta el formulario. */
function errores(valores: ContratoFormulario): Record<string, string> {
  const resultado = esquemaContrato.safeParse(valores);
  return resultado.success
    ? {}
    : Object.fromEntries(
        resultado.error.issues.map((i) => [i.path.join("."), i.message]),
      );
}

describe("esquema del contrato marco", () => {
  it("acepta un contrato completo", () => {
    expect(errores(COMPLETO)).toEqual({});
  });

  it("rechaza título vacío, fin anterior al inicio, monto cero, sin partidas y precio cero", () => {
    expect(errores({ ...COMPLETO, titulo: " " })).toEqual({
      titulo: "Escribe el título del contrato.",
    });
    expect(errores({ ...COMPLETO, vigenciaFin: "2026-11-30" })).toEqual({
      vigenciaFin: "El fin de la vigencia no puede ser anterior al inicio.",
    });
    expect(errores({ ...COMPLETO, montoMaximo: 0 })).toEqual({
      montoMaximo: "El monto máximo debe ser mayor que cero.",
    });
    expect(errores({ ...COMPLETO, partidas: [] })).toEqual({
      partidas: "Agrega al menos una partida con su precio pactado.",
    });
    expect(
      errores({ ...COMPLETO, partidas: [{ productoId: "prod-0001", precioPactado: 0 }] }),
    ).toEqual({ partidas: "Cada precio pactado debe ser mayor que cero." });
  });

  it("un formulario vacío dice a la vez todo lo que falta", () => {
    expect(errores(contratoVacio("2026-12-07"))).toEqual({
      clienteId: "Elige el cliente del contrato.",
      titulo: "Escribe el título del contrato.",
      vigenciaFin: "Elige el fin de la vigencia.",
      montoMaximo: "El monto máximo debe ser mayor que cero.",
      partidas: "Elige el producto de cada partida.",
    });
  });

  it("el inicio vacío se marca en su propio campo", () => {
    expect(errores({ ...COMPLETO, vigenciaInicio: "" })).toEqual({
      vigenciaInicio: "Elige el inicio de la vigencia.",
    });
    expect(errores({ ...COMPLETO, vigenciaInicio: "", vigenciaFin: "" })).toEqual({
      vigenciaInicio: "Elige el inicio de la vigencia.",
      vigenciaFin: "Elige el fin de la vigencia.",
    });
  });

  it("la entrada toma descripción y unidad del catálogo", () => {
    const entrada = entradaDeContrato({ ...COMPLETO, notas: "  Renovable  " }, [
      { id: "prod-0001", descripcion: "Cemento gris", unidad: "PZA" },
      { id: "prod-0002", descripcion: "Varilla", unidad: "KG" },
    ]);
    expect(entrada.partidas).toEqual([
      {
        productoId: "prod-0001",
        descripcion: "Cemento gris",
        unidad: "PZA",
        precioPactado: 125.5,
      },
      {
        productoId: "prod-0002",
        descripcion: "Varilla",
        unidad: "KG",
        precioPactado: 980,
      },
    ]);
    expect(entrada.notas).toBe("Renovable");
  });
});
