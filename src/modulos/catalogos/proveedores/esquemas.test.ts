import { describe, expect, it } from "vitest";

import {
  PROVEEDOR_VACIO,
  datosDeProveedor,
  esquemaProveedor,
  type ProveedorFormulario,
} from "./esquemas";

const PADRON = [{ id: "prov-0001", rfc: "AYR200115P01" }];

const VALIDO: ProveedorFormulario = {
  ...PROVEEDOR_VACIO,
  nombre: "Cimbras del Centro, S.A. de C.V.",
  rfc: "CDC190520P31",
};

function mensajes(
  resultado: ReturnType<ReturnType<typeof esquemaProveedor>["safeParse"]>,
) {
  return resultado.success
    ? {}
    : Object.fromEntries(
        resultado.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      );
}

describe("esquemaProveedor", () => {
  it("rechaza un contratista sin partidas", () => {
    const resultado = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      esContratista: true,
      partidasObra: [],
    });
    expect(resultado.success).toBe(false);
    expect(mensajes(resultado).partidasObra).toBe(
      "Elige al menos una partida de obra que atiende.",
    );
  });

  it("deja sin partidas a un proveedor que no es contratista", () => {
    const resultado = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      esContratista: false,
      partidasObra: ["MUROS", "TECHOS"],
    });
    expect(resultado.success).toBe(true);
    expect(resultado.data?.partidasObra).toEqual([]);
  });

  it("conserva las partidas de un contratista", () => {
    const resultado = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      esContratista: true,
      partidasObra: ["MUROS"],
    });
    expect(resultado.data?.partidasObra).toEqual(["MUROS"]);
  });

  it("rechaza una cuenta bancaria de 17 dígitos y acepta una de 18 con espacios", () => {
    const corta = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      banco: "BBVA",
      cuentaBancaria: "01218000123456789",
    });
    expect(mensajes(corta).cuentaBancaria).toBe(
      "La cuenta CLABE lleva 18 dígitos, sin letras.",
    );
    const completa = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      banco: "BBVA",
      cuentaBancaria: "012 180 001234567891",
    });
    expect(completa.data?.cuentaBancaria).toBe("012180001234567891");
  });

  it("pide el banco cuando se captura la cuenta", () => {
    const resultado = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      cuentaBancaria: "012180001234567891",
    });
    expect(mensajes(resultado).banco).toBe("Escribe el banco de la cuenta CLABE.");
  });

  it("rechaza un RFC repetido salvo el del propio proveedor", () => {
    const repetido = { ...VALIDO, rfc: "ayr200115p01" };
    expect(mensajes(esquemaProveedor(PADRON).safeParse(repetido)).rfc).toBe(
      "Ya hay un proveedor con ese RFC.",
    );
    expect(esquemaProveedor(PADRON, "prov-0001").safeParse(repetido).success).toBe(true);
  });
});

describe("datosDeProveedor", () => {
  it("normaliza el RFC y guarda como ausentes los campos vacíos", () => {
    const resultado = esquemaProveedor(PADRON).safeParse({
      ...VALIDO,
      rfc: "cdc190520p31",
    });
    expect(resultado.success).toBe(true);
    if (!resultado.success) return;
    const datos = datosDeProveedor(resultado.data);
    expect(datos.rfc).toBe("CDC190520P31");
    expect(datos.banco).toBeUndefined();
    expect(datos.cuentaBancaria).toBeUndefined();
  });
});
