import { describe, expect, it } from "vitest";

import { ETIQUETA_ORIGEN_CUENTA, editaImportes, seCancelaDesdeFinanzas } from "./cuentas";

describe("origen RENTA de las cuentas por cobrar", () => {
  it("se etiqueta como «Renta de local»", () => {
    expect(ETIQUETA_ORIGEN_CUENTA.RENTA).toBe("Renta de local");
  });

  it("una renta no se cancela ni se edita en sus importes desde Finanzas", () => {
    expect(seCancelaDesdeFinanzas("RENTA")).toBe(false);
    expect(editaImportes("RENTA")).toBe(false);
  });
});
