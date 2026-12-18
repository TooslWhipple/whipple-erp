import { describe, expect, it } from "vitest";

import { indiceDelUltimoDato } from "./grafica-lineas";

describe("indiceDelUltimoDato", () => {
  it("devuelve la última fila con valor de la serie", () => {
    const datos: Record<string, string | number>[] = [
      { real: 1 },
      { real: 2 },
      { real: 3 },
      { x: "a" },
      { real: "" },
    ];
    expect(indiceDelUltimoDato(datos, "real")).toBe(2);
  });

  it("devuelve undefined sin ningún dato", () => {
    expect(indiceDelUltimoDato([{ x: "a" }, { x: "b" }], "real")).toBeUndefined();
    expect(indiceDelUltimoDato([], "real")).toBeUndefined();
  });
});
