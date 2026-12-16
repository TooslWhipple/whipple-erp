import { describe, expect, it } from "vitest";

import { crearLocal } from "../../dominio/fixtures";
import {
  cotizacionVacia,
  entradaDeFormulario,
  esquemaCotizacion,
  esquemaOferta,
  type CotizacionFormulario,
} from "./esquemas";

const LOCAL = crearLocal(); // lista $10,000 y mínimo $9,000

function formulario(parcial: Partial<CotizacionFormulario> = {}): CotizacionFormulario {
  return {
    ...cotizacionVacia(LOCAL, "usr-010", "2026-12-13", "alimentos"),
    clienteId: "cli-0001",
    nombreComercial: "Café",
    ...parcial,
  };
}

function errores(valores: CotizacionFormulario): string[] {
  const resultado = esquemaCotizacion.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.path.join("."));
}

describe("esquema de la cotización", () => {
  it("la renta nace en el precio de lista y se puede guardar bajo el mínimo", () => {
    expect(cotizacionVacia(LOCAL, "usr-010", "2026-12-13", "moda").rentaMensual).toBe(
      10_000,
    );
    expect(errores(formulario({ rentaMensual: 8_000 }))).toEqual([]);
  });

  it("el plazo va de 1 a 60 meses", () => {
    expect(errores(formulario({ plazoMeses: 0 }))).toContain("plazoMeses");
    expect(errores(formulario({ plazoMeses: 61 }))).toContain("plazoMeses");
    expect(errores(formulario({ plazoMeses: 1 }))).toEqual([]);
    expect(errores(formulario({ plazoMeses: 60 }))).toEqual([]);
    expect(
      esquemaOferta.safeParse({ rentaMensual: 1, plazoMeses: 61, mesesGracia: 0 })
        .success,
    ).toBe(false);
  });

  it("la gracia debe ser menor que el plazo", () => {
    expect(errores(formulario({ plazoMeses: 2, mesesGracia: 2 }))).toContain(
      "mesesGracia",
    );
  });

  it("pide el cliente o el nombre del prospecto, y un RFC de prospecto debe ser válido y de su tipo", () => {
    expect(errores(formulario({ clienteId: "" }))).toContain("clienteId");
    const prospecto = formulario({ tipoDestinatario: "PROSPECTO", prospectoNombre: "" });
    expect(errores(prospecto)).toContain("prospectoNombre");
    expect(
      errores({ ...prospecto, prospectoNombre: "Uno", prospectoRfc: "XYZ" }),
    ).toContain("prospectoRfc");
    expect(
      errores({
        ...prospecto,
        prospectoNombre: "Uno",
        prospectoRfc: "TELM900312QW5",
        prospectoTipoPersona: "MORAL",
      }),
    ).toContain("prospectoRfc");
    expect(errores({ ...prospecto, prospectoNombre: "Uno", prospectoRfc: "" })).toEqual(
      [],
    );
  });

  it("sin regla propia pacta la del local", () => {
    expect(entradaDeFormulario(formulario(), LOCAL).reglaPactada).toEqual(LOCAL.regla);
  });
});
