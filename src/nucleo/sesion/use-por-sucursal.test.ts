import { describe, expect, it } from "vitest";

import { eleccionVigente, zonaVigente } from "./use-por-sucursal";

describe("eleccionVigente", () => {
  it("devuelve lo elegido en la sucursal activa", () => {
    expect(
      eleccionVigente({ sucursalId: "suc-1", valor: "Saltillo" }, "suc-1", "X"),
    ).toBe("Saltillo");
  });

  it("vuelve al valor inicial al cambiar de sucursal, incluida «Todas»", () => {
    const eleccion = { sucursalId: "suc-1", valor: "Saltillo" };
    expect(eleccionVigente(eleccion, "suc-2", "X")).toBe("X");
    expect(eleccionVigente(eleccion, null, "X")).toBe("X");
  });
});

describe("zonaVigente", () => {
  const zonas = ["Monterrey Norte", "Saltillo"];

  it("conserva la zona que sigue a la vista", () => {
    expect(zonaVigente("Saltillo", zonas)).toBe("Saltillo");
  });

  it("olvida la zona que ya no está y deja «todas»", () => {
    expect(zonaVigente("Torreón", zonas)).toBeUndefined();
    expect(zonaVigente("Saltillo", [])).toBeUndefined();
    expect(zonaVigente(undefined, zonas)).toBeUndefined();
  });
});
