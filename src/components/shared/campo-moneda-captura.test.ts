import { describe, expect, it } from "vitest";

import { interpretarImporte, textoAlEnfocar, textoImporte } from "./campo-moneda-captura";

describe("interpretarImporte", () => {
  it("acepta separador de miles, signo de pesos y hasta dos decimales", () => {
    expect(interpretarImporte("1,000.00")).toBe(1000);
    expect(interpretarImporte("$ 2,500.5")).toBe(2500.5);
    expect(interpretarImporte("2000")).toBe(2000);
  });

  it("rechaza lo vacío y lo que no es una cifra con dos decimales", () => {
    expect(interpretarImporte("")).toBeUndefined();
    expect(interpretarImporte("12.345")).toBeUndefined();
    expect(interpretarImporte("abc")).toBeUndefined();
  });

  it("lee de vuelta cualquier texto que el campo muestra", () => {
    for (const valor of [0, 1000, 1500.5, -1234.5, 10_002_000, 999_999_999]) {
      expect(interpretarImporte(textoImporte(valor))).toBe(valor);
    }
  });
});

describe("textoImporte", () => {
  it("formatea con separador de miles y dos decimales, o vacío sin valor", () => {
    expect(textoImporte(1000)).toBe("1,000.00");
    expect(textoImporte(10_002_000)).toBe("10,002,000.00");
    expect(textoImporte(undefined)).toBe("");
  });
});

describe("textoAlEnfocar", () => {
  it("es idéntico al texto mostrado sin foco, para que enfocar no reescriba el valor", () => {
    for (const valor of [undefined, 0, 1000, 1500.5, -1234.5, 10_002_000, 999_999_999]) {
      expect(textoAlEnfocar(valor)).toBe(textoImporte(valor));
    }
  });

  it("se puede reemplazar todo el texto: lo insertado se interpreta solo", () => {
    expect(interpretarImporte("2000")).toBe(2000);
    expect(textoAlEnfocar(10_002_000)).toBe("10,002,000.00");
  });
});
