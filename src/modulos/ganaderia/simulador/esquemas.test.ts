import { describe, expect, it } from "vitest";

import { esquemaSimulador, SIMULADOR_VACIO, type SimuladorFormulario } from "./esquemas";

const VALIDO: SimuladorFormulario = {
  proveedorId: "pga-0001",
  cabezas: 100,
  pesoOrigen: 300,
  precioOfrecido: 55,
  horasEnRuta: 9,
  raza: "",
};

function mensajes(valores: SimuladorFormulario): string[] {
  const resultado = esquemaSimulador.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.message);
}

describe("esquema del simulador de compra", () => {
  it("acepta un escenario completo y la raza es opcional", () => {
    expect(esquemaSimulador.safeParse(VALIDO).success).toBe(true);
    const conRaza = esquemaSimulador.safeParse({ ...VALIDO, raza: "  Charolais  " });
    expect(conRaza.data?.raza).toBe("Charolais");
  });

  it("exige el proveedor", () => {
    expect(mensajes({ ...VALIDO, proveedorId: "" })).toEqual([
      "Elige el proveedor de ganado.",
    ]);
  });

  it("exige cabezas enteras mayores a cero", () => {
    for (const cabezas of [0, -3, 1.5, Number.NaN]) {
      expect(mensajes({ ...VALIDO, cabezas })).toEqual([
        "Las cabezas deben ser un número entero mayor a cero.",
      ]);
    }
  });

  it("exige peso y precio mayores a cero", () => {
    for (const valor of [0, -1, Number.NaN]) {
      expect(mensajes({ ...VALIDO, pesoOrigen: valor })).toEqual([
        "El peso de origen debe ser mayor a cero.",
      ]);
      expect(mensajes({ ...VALIDO, precioOfrecido: valor })).toEqual([
        "El precio ofrecido debe ser mayor a cero.",
      ]);
    }
  });

  it("acepta horas en cero y rechaza las negativas o vacías", () => {
    expect(mensajes({ ...VALIDO, horasEnRuta: 0 })).toEqual([]);
    for (const horasEnRuta of [-1, Number.NaN]) {
      expect(mensajes({ ...VALIDO, horasEnRuta })).toEqual([
        "Las horas en ruta deben ser cero o más.",
      ]);
    }
  });

  it("el formulario vacío no es válido", () => {
    expect(esquemaSimulador.safeParse(SIMULADOR_VACIO).success).toBe(false);
  });
});
