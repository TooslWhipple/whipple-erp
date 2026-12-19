import { describe, expect, it } from "vitest";

import {
  conteoDeFormulario,
  conteoVacio,
  datosDeCaja,
  esquemaApertura,
  esquemaCaja,
  esquemaConteo,
  esquemaCorteParcial,
  esquemaRetiro,
} from "./esquemas";

describe("formularios de la caja", () => {
  it("la apertura exige paridad mayor a cero y fondo no negativo", () => {
    expect(esquemaApertura.safeParse({ fondoInicial: 0, tipoCambio: 17.6 }).success).toBe(
      true,
    );
    expect(
      esquemaApertura.safeParse({ fondoInicial: -1, tipoCambio: 17.6 }).success,
    ).toBe(false);
    expect(
      esquemaApertura.safeParse({ fondoInicial: 1_500, tipoCambio: 0 }).success,
    ).toBe(false);
    expect(
      esquemaApertura.safeParse({ fondoInicial: undefined, tipoCambio: 17 }).success,
    ).toBe(false);
  });

  it("el retiro exige monto positivo y un motivo de al menos tres caracteres", () => {
    expect(
      esquemaRetiro.safeParse({ monto: 300, motivo: " Depósito " }).data?.motivo,
    ).toBe("Depósito");
    expect(esquemaRetiro.safeParse({ monto: 0, motivo: "Depósito" }).success).toBe(false);
    expect(esquemaRetiro.safeParse({ monto: 300, motivo: " ab " }).success).toBe(false);
    expect(esquemaCorteParcial.safeParse({ monto: -5 }).success).toBe(false);
  });

  it("el conteo acepta ceros y rechaza piezas negativas o fraccionarias", () => {
    const vacio = conteoVacio();
    expect(esquemaConteo.safeParse(vacio).success).toBe(true);
    const conBilletes = vacio.piezas.map((_, indice) => (indice === 1 ? 3 : 0));
    expect(conteoDeFormulario({ ...vacio, piezas: conBilletes }).piezas).toMatchObject({
      "500": 3,
      "0.5": 0,
    });
    expect(
      esquemaConteo.safeParse({ ...vacio, piezas: vacio.piezas.map(() => -1) }).success,
    ).toBe(false);
    expect(
      esquemaConteo.safeParse({ ...vacio, piezas: vacio.piezas.map(() => 1.5) }).success,
    ).toBe(false);
    expect(esquemaConteo.safeParse({ ...vacio, dolares: -10 }).success).toBe(false);
  });

  it("una caja sin persona asignada no lleva usuario", () => {
    const valores = esquemaCaja.parse({
      nombre: " Caja 3 ",
      usuarioId: "",
      limiteDeEfectivo: 5_000,
    });
    expect(datosDeCaja(valores)).toEqual({ nombre: "Caja 3", limiteDeEfectivo: 5_000 });
    expect(esquemaCaja.safeParse({ ...valores, limiteDeEfectivo: 0 }).success).toBe(
      false,
    );
  });
});
