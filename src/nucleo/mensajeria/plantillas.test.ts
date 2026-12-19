import { describe, expect, it } from "vitest";

import { renderPlantilla, variablesSinReemplazar } from "./plantillas";

describe("renderPlantilla", () => {
  it("reemplaza las variables", () => {
    expect(
      renderPlantilla("Hola {{nombre}}, debes {{monto}}.", {
        nombre: "Ana",
        monto: "$10",
      }),
    ).toEqual({ texto: "Hola Ana, debes $10.", faltantes: [] });
  });

  it("reemplaza la misma variable cada vez que aparece", () => {
    expect(renderPlantilla("{{a}} y {{a}}", { a: "x" }).texto).toBe("x y x");
  });

  it("lista las variables sin valor, una vez cada una, y las deja en el texto", () => {
    expect(renderPlantilla("{{a}} {{b}} {{b}}", { a: "1" })).toEqual({
      texto: "1 {{b}} {{b}}",
      faltantes: ["b"],
    });
  });

  it("acepta un valor vacío como valor", () => {
    expect(renderPlantilla("[{{a}}]", { a: "" })).toEqual({ texto: "[]", faltantes: [] });
  });
});

describe("variablesSinReemplazar", () => {
  it("encuentra las variables que quedan", () => {
    expect(variablesSinReemplazar("Hola {{x}} {{ y }} {{x}}")).toEqual(["x", "y"]);
    expect(variablesSinReemplazar("sin variables")).toEqual([]);
  });
});
