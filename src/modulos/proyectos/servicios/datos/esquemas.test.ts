import { describe, expect, it } from "vitest";

import { esquemaServicio, partidaVacia, servicioVacio } from "./esquemas";

const VALIDO = {
  ...servicioVacio("2026-12-07"),
  nombre: "Renta de generador",
  clienteId: "cli-0001",
  zona: "Saltillo",
  responsableId: "usr-015",
  fin: "2027-01-31",
  importe: 0,
  partidas: [{ descripcion: "Generador", requerido: 1 }],
};

function errores(valores: unknown): Record<string, string> {
  const resultado = esquemaServicio.safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    resultado.error.issues.map((issue) => [issue.path.join("."), issue.message]),
  );
}

describe("esquema de un servicio", () => {
  it("acepta un servicio completo, con importe cero", () => {
    expect(errores(VALIDO)).toEqual({});
  });

  it("el alta vacía pide nombre, cliente, zona, responsable e importe", () => {
    expect(errores(servicioVacio("2026-12-07"))).toEqual({
      nombre: "Escribe el nombre del servicio.",
      clienteId: "Elige el cliente.",
      zona: "Elige la zona.",
      responsableId: "Elige al responsable.",
      importe: "Escribe el importe; puede ser 0.",
    });
  });

  it("rechaza un fin anterior al inicio y un importe negativo", () => {
    expect(errores({ ...VALIDO, fin: "2026-12-01", importe: -5 })).toEqual({
      fin: "El fin no puede ser anterior al inicio.",
      importe: "El importe no puede ser negativo.",
    });
  });

  it("una partida pide descripción y requerido mayor que cero", () => {
    expect(errores({ ...VALIDO, partidas: [partidaVacia()] })).toEqual({
      "partidas.0.descripcion": "Describe la partida.",
      "partidas.0.requerido": "Escribe la cantidad requerida.",
    });
    expect(
      errores({ ...VALIDO, partidas: [{ descripcion: "Cable", requerido: 0 }] }),
    ).toEqual({
      "partidas.0.requerido": "La cantidad requerida debe ser mayor que cero.",
    });
  });

  it("una zona de puros espacios no vale", () => {
    expect(errores({ ...VALIDO, zona: "   " })).toEqual({ zona: "Elige la zona." });
  });
});
