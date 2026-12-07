import { describe, expect, it } from "vitest";

import {
  CLIENTE_VACIO,
  MENSAJE_RFC_INVALIDO,
  SIN_VENDEDOR,
  datosDeCliente,
  esquemaCliente,
  type ClienteFormulario,
} from "./esquemas";

const PADRON = [
  { id: "cli-0001", rfc: "DIC200115C01" },
  { id: "cli-0002", rfc: "GIV190301C02" },
];

const VALIDO: ClienteFormulario = {
  ...CLIENTE_VACIO,
  nombre: "Constructora Nueva, S.A. de C.V.",
  rfc: "CNU210304C41",
  correo: "compras@nueva.ejemplo.mx",
};

function errorEn(
  resultado: ReturnType<ReturnType<typeof esquemaCliente>["safeParse"]>,
  campo: string,
) {
  return resultado.success
    ? undefined
    : resultado.error.issues.find((issue) => issue.path[0] === campo)?.message;
}

describe("esquemaCliente", () => {
  it("acepta un cliente válido", () => {
    expect(esquemaCliente(PADRON).safeParse(VALIDO).success).toBe(true);
  });

  it("rechaza un RFC mal formado", () => {
    const resultado = esquemaCliente(PADRON).safeParse({ ...VALIDO, rfc: "ABC123" });
    expect(errorEn(resultado, "rfc")).toBe(MENSAJE_RFC_INVALIDO);
  });

  it("rechaza un RFC repetido aunque venga en minúsculas", () => {
    const resultado = esquemaCliente(PADRON).safeParse({
      ...VALIDO,
      rfc: "dic200115c01",
    });
    expect(errorEn(resultado, "rfc")).toBe("Ya hay un cliente con ese RFC.");
  });

  it("acepta el mismo RFC cuando se edita al propio cliente", () => {
    const resultado = esquemaCliente(PADRON, "cli-0001").safeParse({
      ...VALIDO,
      rfc: "DIC200115C01",
    });
    expect(resultado.success).toBe(true);
  });

  it("rechaza un correo inválido y acepta el correo vacío", () => {
    const invalido = esquemaCliente(PADRON).safeParse({ ...VALIDO, correo: "compras@" });
    expect(errorEn(invalido, "correo")).toBeDefined();
    expect(esquemaCliente(PADRON).safeParse({ ...VALIDO, correo: "" }).success).toBe(
      true,
    );
  });

  it("limita los días de crédito de 0 a 180", () => {
    expect(
      esquemaCliente(PADRON).safeParse({ ...VALIDO, diasCredito: 181 }).success,
    ).toBe(false);
    expect(esquemaCliente(PADRON).safeParse({ ...VALIDO, diasCredito: -1 }).success).toBe(
      false,
    );
    expect(
      esquemaCliente(PADRON).safeParse({ ...VALIDO, diasCredito: Number.NaN }).success,
    ).toBe(false);
    expect(
      esquemaCliente(PADRON).safeParse({ ...VALIDO, diasCredito: 180 }).success,
    ).toBe(true);
  });
});

describe("datosDeCliente", () => {
  it("normaliza el RFC, deduce el tipo de persona y quita los vacíos", () => {
    const datos = datosDeCliente({
      ...VALIDO,
      rfc: "trsr800312c06",
      correo: "",
      vendedorId: SIN_VENDEDOR,
    });
    expect(datos.rfc).toBe("TRSR800312C06");
    expect(datos.tipoPersona).toBe("FISICA");
    expect(datos.correo).toBeUndefined();
    expect(datos.vendedorId).toBeUndefined();
  });
});
