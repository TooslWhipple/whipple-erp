import { describe, expect, it } from "vitest";

import { esquemaCosteo, esquemaEtiquetas, gastosDeFormulario } from "./esquemas";

describe("formulario de costeo", () => {
  it("un gasto de cero o sin concepto se rechaza, igual que un costeo sin gastos", () => {
    expect(
      esquemaCosteo.safeParse({ gastos: [{ concepto: "FLETE", importe: 0 }] }).success,
    ).toBe(false);
    expect(
      esquemaCosteo.safeParse({ gastos: [{ concepto: "", importe: 50 }] }).success,
    ).toBe(false);
    expect(esquemaCosteo.safeParse({ gastos: [] }).success).toBe(false);
  });

  it("dos gastos válidos pasan y salen como gastos del servicio", () => {
    const resultado = esquemaCosteo.safeParse({
      gastos: [
        { concepto: "FLETE", importe: 60 },
        { concepto: "ADUANA", importe: 40 },
      ],
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(gastosDeFormulario(resultado.data)).toEqual([
        { concepto: "FLETE", importe: 60 },
        { concepto: "ADUANA", importe: 40 },
      ]);
    }
  });
});

describe("formulario de etiquetas", () => {
  it("fuera de 1 a 99 se rechaza", () => {
    expect(esquemaEtiquetas.safeParse({ cantidades: [0] }).success).toBe(false);
    expect(esquemaEtiquetas.safeParse({ cantidades: [100] }).success).toBe(false);
    expect(esquemaEtiquetas.safeParse({ cantidades: [1.5] }).success).toBe(false);
    expect(esquemaEtiquetas.safeParse({ cantidades: [1, 99] }).success).toBe(true);
  });
});
