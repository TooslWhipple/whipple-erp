import { describe, expect, it } from "vitest";

import { esquemaConfiguracion, esquemaSincronizar } from "./esquemas";

function primerMensaje(resultado: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) {
  return resultado.error?.issues[0]?.message;
}

describe("esquema de la configuración", () => {
  it("exige un destino y al menos una entidad", () => {
    expect(
      primerMensaje(
        esquemaConfiguracion.safeParse({
          destino: "",
          entidadesActivas: ["POLIZAS"],
          automatica: false,
        }),
      ),
    ).toBe("Elige el ERP al que se manda la información.");
    const sinEntidades = esquemaConfiguracion.safeParse({
      destino: "ODOO",
      entidadesActivas: [],
      automatica: false,
    });
    expect(sinEntidades.success).toBe(false);
    expect(primerMensaje(sinEntidades)).toBe(
      "Marca al menos una entidad para sincronizar.",
    );
    expect(
      esquemaConfiguracion.safeParse({
        destino: "ODOO",
        entidadesActivas: ["CLIENTES"],
        automatica: true,
      }).success,
    ).toBe(true);
  });
});

describe("esquema de sincronizar", () => {
  it("las pólizas exigen el mes y los clientes no", () => {
    const sinMes = esquemaSincronizar.safeParse({ entidad: "POLIZAS" });
    expect(sinMes.success).toBe(false);
    expect(primerMensaje(sinMes)).toBe("Elige el mes de las pólizas.");
    expect(
      esquemaSincronizar.safeParse({ entidad: "POLIZAS", periodo: "2026-11" }).success,
    ).toBe(true);
    expect(esquemaSincronizar.safeParse({ entidad: "CLIENTES" }).success).toBe(true);
  });
});
