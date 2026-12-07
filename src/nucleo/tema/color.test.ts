import { describe, expect, it } from "vitest";

import {
  CONTRASTE_AA,
  SUPERFICIE_TEMA,
  contraste,
  contrasteSobre,
  esHexValido,
  tonosDeMarca,
  variablesDeMarca,
} from "./color";

describe("esHexValido", () => {
  it("acepta #rgb y #rrggbb", () => {
    expect(esHexValido("#2f5bea")).toBe(true);
    expect(esHexValido("#2F5BEA")).toBe(true);
    expect(esHexValido("#abc")).toBe(true);
  });

  it("rechaza un hexadecimal mal formado", () => {
    expect(esHexValido("2f5bea")).toBe(false);
    expect(esHexValido("#2f5be")).toBe(false);
    expect(esHexValido("#gggggg")).toBe(false);
    expect(esHexValido("azul")).toBe(false);
    expect(esHexValido("")).toBe(false);
  });
});

describe("contrasteSobre", () => {
  it("alcanza 4.5 a 1 con un color claro y con uno oscuro", () => {
    for (const fondo of ["#ffe066", "#f6f7f9", "#0b1f3a", "#2f5bea", "#777777"]) {
      expect(contraste(contrasteSobre(fondo), fondo)).toBeGreaterThanOrEqual(
        CONTRASTE_AA,
      );
    }
  });
});

describe("tonosDeMarca", () => {
  it("el texto sobre la marca alcanza 4.5 a 1 con un color claro y con uno oscuro", () => {
    for (const marca of ["#ffe066", "#0b1f3a"]) {
      for (const tema of ["claro", "oscuro"] as const) {
        const tonos = tonosDeMarca(marca, tema);
        expect(contraste(tonos.texto, tonos.primario)).toBeGreaterThanOrEqual(
          CONTRASTE_AA,
        );
        expect(contraste(tonos.texto, tonos.hover)).toBeGreaterThanOrEqual(CONTRASTE_AA);
      }
    }
  });

  it("en tema oscuro aclara una marca muy oscura hasta ser legible sobre el fondo", () => {
    const marca = "#0b1f3a";
    expect(contraste(marca, SUPERFICIE_TEMA.oscuro)).toBeLessThan(CONTRASTE_AA);
    const tonos = tonosDeMarca(marca, "oscuro");
    expect(contraste(tonos.primario, SUPERFICIE_TEMA.oscuro)).toBeGreaterThanOrEqual(
      CONTRASTE_AA,
    );
  });

  it("conserva la marca inicial en tema claro", () => {
    expect(tonosDeMarca("#2f5bea", "claro").primario).toBe("#2f5bea");
  });

  it("el fondo sutil queda cerca de la superficie", () => {
    const { sutil } = tonosDeMarca("#2f5bea", "claro");
    expect(contraste(sutil, SUPERFICIE_TEMA.claro)).toBeLessThan(1.3);
  });
});

describe("variablesDeMarca", () => {
  it("da una variable por tema y derivado con su tono", () => {
    const tonos = {
      claro: tonosDeMarca("#0f766e", "claro"),
      oscuro: tonosDeMarca("#0f766e", "oscuro"),
    };
    const variables = variablesDeMarca(tonos);
    expect(Object.keys(variables)).toHaveLength(8);
    expect(variables["--marca-claro-primario"]).toBe(tonos.claro.primario);
    expect(variables["--marca-oscuro-texto"]).toBe(tonos.oscuro.texto);
    expect(variables["--marca-oscuro-sutil"]).toBe(tonos.oscuro.sutil);
  });
});
