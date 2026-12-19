import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  esquemaCanje,
  esquemaReglaDePuntos,
  type CanjeFormulario,
  type ReglaFormulario,
} from "./esquemas";

const REGLA = { pesosPorBloque: 50, puntosPorBloque: 1, valorDelPunto: 1 };

/** Los errores por ruta («puntos»), el primero de cada una, o vacío si es válido. */
function erroresPorRuta(esquema: z.ZodType, valores: unknown): Record<string, string> {
  const resultado = esquema.safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    [...resultado.error.issues].reverse().map((i) => [i.path.join("."), i.message]),
  );
}

function erroresDeRegla(valores: ReglaFormulario): Record<string, string> {
  return erroresPorRuta(esquemaReglaDePuntos, valores);
}

function erroresDeCanje(valores: CanjeFormulario, saldo: number): Record<string, string> {
  return erroresPorRuta(esquemaCanje(saldo), valores);
}

describe("configuración de puntos", () => {
  it("acepta una equivalencia válida", () => {
    expect(erroresDeRegla(REGLA)).toEqual({});
  });

  it("rechaza ceros, negativos y decimales en pesos por bloque y en puntos", () => {
    for (const valor of [0, -50, 49.5]) {
      expect(erroresDeRegla({ ...REGLA, pesosPorBloque: valor }).pesosPorBloque).toMatch(
        /entero/,
      );
      expect(
        erroresDeRegla({ ...REGLA, puntosPorBloque: valor }).puntosPorBloque,
      ).toMatch(/entero/);
    }
    expect(erroresDeRegla({ ...REGLA, valorDelPunto: 0 }).valorDelPunto).toMatch(/mayor/);
  });
});

describe("canje", () => {
  it("rechaza más que el saldo, cero y decimales", () => {
    expect(erroresDeCanje({ puntos: 16, referencia: "Ticket" }, 15).puntos).toMatch(
      /15 puntos/,
    );
    expect(erroresDeCanje({ puntos: 0, referencia: "Ticket" }, 15).puntos).toMatch(
      /entero/,
    );
    expect(erroresDeCanje({ puntos: 2.5, referencia: "Ticket" }, 15).puntos).toMatch(
      /entero/,
    );
  });

  it("pide la referencia y acepta un canje dentro del saldo", () => {
    expect(erroresDeCanje({ puntos: 5, referencia: " " }, 15).referencia).toMatch(
      /referencia/,
    );
    expect(erroresDeCanje({ puntos: 5, referencia: "Ticket 12" }, 15)).toEqual({});
  });
});
