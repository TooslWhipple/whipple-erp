import { describe, expect, it } from "vitest";

import { esquemaGasolina } from "./esquemas";

describe("esquema de gasolina adicional", () => {
  it("acepta un importe positivo con motivo", () => {
    expect(esquemaGasolina.safeParse({ monto: 300, motivo: "Ruta larga" }).success).toBe(
      true,
    );
  });

  it("rechaza un importe cero o negativo", () => {
    expect(esquemaGasolina.safeParse({ monto: 0, motivo: "Ruta larga" }).success).toBe(
      false,
    );
    expect(esquemaGasolina.safeParse({ monto: -50, motivo: "Ruta larga" }).success).toBe(
      false,
    );
  });

  it("rechaza un motivo vacío", () => {
    const resultado = esquemaGasolina.safeParse({ monto: 300, motivo: "   " });
    expect(resultado.error?.issues[0]?.message).toBe(
      "Escribe por qué necesitas gasolina adicional.",
    );
  });
});
