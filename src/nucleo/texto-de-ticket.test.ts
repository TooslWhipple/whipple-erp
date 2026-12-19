import { describe, expect, it } from "vitest";

import {
  ANCHO_TICKET,
  centrarTexto,
  partirTexto,
  renglonDeTicket,
} from "./texto-de-ticket";

describe("texto de ticket", () => {
  it("el ancho es de 32 columnas y ninguna línea lo pasa", () => {
    expect(ANCHO_TICKET).toBe(32);
    const lineas = [
      ...partirTexto("Materiales para construcción del norte de México", ANCHO_TICKET),
      ...renglonDeTicket("Total", "$1,234,567.89", ANCHO_TICKET),
      centrarTexto("Gracias por su compra", ANCHO_TICKET),
    ];
    expect(lineas.every((linea) => linea.length <= ANCHO_TICKET)).toBe(true);
  });

  it("el importe va completo a la derecha y, si no cabe junto a la etiqueta, baja a su propia línea", () => {
    expect(renglonDeTicket("Total", "$100.00", 20)).toEqual(["Total        $100.00"]);
    const largo = renglonDeTicket(
      "Varilla corrugada de 3/8 pulgadas",
      "$12,345,678.90",
      ANCHO_TICKET,
    );
    expect(largo.at(-1)).toBe("$12,345,678.90".padStart(ANCHO_TICKET));
    expect(largo.slice(0, -1).join(" ")).toBe("Varilla corrugada de 3/8 pulgadas");
  });

  it("una palabra más larga que el ancho se parte", () => {
    expect(partirTexto("ABCDEFGHIJ corto", 4)).toEqual([
      "ABCD",
      "EFGH",
      "IJ",
      "cort",
      "o",
    ]);
  });

  it("el texto centrado lleva a la izquierda la mitad del margen", () => {
    expect(centrarTexto("Hola", 10)).toBe("   Hola");
    expect(centrarTexto("Hola", 9)).toBe("  Hola");
    expect(centrarTexto("Texto muy largo", 5)).toBe("Texto");
  });
});
