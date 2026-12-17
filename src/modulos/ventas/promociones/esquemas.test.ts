import { describe, expect, it } from "vitest";

import { esquemaPromocion, promocionVacia, type PromocionFormulario } from "./esquemas";

const VALIDA: PromocionFormulario = {
  ...promocionVacia("2026-12-10"),
  nombre: "Temporada de colados",
  descuento: 25,
  fin: "2026-12-31",
};

/** Los errores por ruta («fin»), el primero de cada una, o vacío si es válido. */
function erroresDePromocion(valores: PromocionFormulario): Record<string, string> {
  const resultado = esquemaPromocion.safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    [...resultado.error.issues].reverse().map((i) => [i.path.join("."), i.message]),
  );
}

describe("esquema de promoción", () => {
  it("rechaza nombre vacío", () => {
    expect(erroresDePromocion({ ...VALIDA, nombre: "  " }).nombre).toMatch(/nombre/);
  });

  it("rechaza descuento negativo o arriba de 60", () => {
    expect(erroresDePromocion({ ...VALIDA, descuento: -1 }).descuento).toMatch(/60%/);
    expect(erroresDePromocion({ ...VALIDA, descuento: 61 }).descuento).toMatch(/60%/);
  });

  it("rechaza fin anterior al inicio", () => {
    expect(erroresDePromocion({ ...VALIDA, fin: "2026-12-01" }).fin).toMatch(/anterior/);
  });

  it("acepta una promoción a crédito con descuento cero y otra sin fecha fin", () => {
    expect(erroresDePromocion({ ...VALIDA, tipo: "CREDITO", descuento: 0 })).toEqual({});
    expect(erroresDePromocion({ ...VALIDA, fin: "" })).toEqual({});
  });
});
