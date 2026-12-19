import { describe, expect, it } from "vitest";

import {
  entradaDeFormulario,
  esquemaEmbarque,
  formularioDeEmbarque,
  type EmbarqueFormulario,
} from "./esquemas";

const COMPLETO: EmbarqueFormulario = {
  ordenCompraId: "",
  proveedor: "Ningbo Ocean Tools Ltd.",
  mercancia: "Herramienta eléctrica de mano",
  naviera: "COSCO Shipping",
  puertoOrigen: "Ningbo",
  puertoDestino: "Veracruz",
  booking: "COSU-BK-7010344",
  bl: "COSU6410982110",
  etd: "2026-12-10",
  eta: "2027-01-12",
  contenedores: [{ numero: "COSU1234567", tipo: "40HC" }],
};

function errores(valores: EmbarqueFormulario): Record<string, string> {
  const resultado = esquemaEmbarque.safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    resultado.error.issues.map((i) => [i.path.join("."), i.message]),
  );
}

describe("esquema del embarque", () => {
  it("un embarque completo pasa y su entrada no liga orden", () => {
    const resultado = esquemaEmbarque.safeParse(COMPLETO);
    expect(resultado.success).toBe(true);
    expect(entradaDeFormulario(COMPLETO).ordenCompraId).toBeUndefined();
  });

  it("sin contenedor se rechaza con su mensaje", () => {
    expect(errores({ ...COMPLETO, contenedores: [] })).toEqual({
      contenedores: "Agrega al menos un contenedor.",
    });
  });

  it("un contenedor repetido marca el segundo", () => {
    expect(
      errores({
        ...COMPLETO,
        contenedores: [
          { numero: "COSU1234567", tipo: "40HC" },
          { numero: "cosu1234567", tipo: "20" },
        ],
      }),
    ).toEqual({ "contenedores.1.numero": "El contenedor COSU1234567 está repetido." });
  });

  it("con la ETA anterior a la ETD se rechaza con su mensaje", () => {
    expect(errores({ ...COMPLETO, eta: "2026-12-09" })).toEqual({
      eta: "La ETA no puede ser anterior a la ETD.",
    });
  });

  it("con el booking vacío se rechaza con su mensaje", () => {
    expect(errores({ ...COMPLETO, booking: " " })).toEqual({
      booking: "Escribe el número de booking.",
    });
  });

  it("con una naviera fuera de la lista se rechaza con su mensaje", () => {
    expect(errores({ ...COMPLETO, naviera: "Naviera Patito" })).toEqual({
      naviera: "Elige una naviera de la lista.",
    });
  });

  it("un embarque nuevo propone la ETD hoy, la ETA a 30 días y un contenedor vacío", () => {
    const nuevo = formularioDeEmbarque(undefined, "2026-12-07");
    expect(nuevo.etd).toBe("2026-12-07");
    expect(nuevo.eta).toBe("2027-01-06");
    expect(nuevo.contenedores).toHaveLength(1);
  });
});
