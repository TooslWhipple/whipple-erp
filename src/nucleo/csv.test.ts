import { describe, expect, it } from "vitest";

import { aCsv } from "./csv";

describe("aCsv", () => {
  it("arma encabezados y filas", () => {
    expect(
      aCsv(
        ["Folio", "Total"],
        [
          ["A-1", 100],
          ["A-2", 250.5],
        ],
      ),
    ).toBe("Folio,Total\r\nA-1,100\r\nA-2,250.5");
  });

  it("escapa comas, comillas y saltos de línea", () => {
    expect(aCsv(["Nombre"], [['Constructora "Norte", S.A.'], ["dos\nlíneas"]])).toBe(
      'Nombre\r\n"Constructora ""Norte"", S.A."\r\n"dos\nlíneas"',
    );
  });
});
