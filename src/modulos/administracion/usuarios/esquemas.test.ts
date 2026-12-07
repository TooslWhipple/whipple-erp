import { describe, expect, it } from "vitest";

import { esquemaUsuario } from "./esquemas";

const VALIDO = {
  nombre: "  Ana Pérez ",
  correo: " ana@empresa.com ",
  cargo: "",
  rolId: "rol-finanzas",
  sucursalId: "suc-001",
  esVendedor: false,
};

describe("esquemaUsuario", () => {
  it("recorta espacios y acepta un usuario completo", () => {
    const resultado = esquemaUsuario.safeParse(VALIDO);
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.nombre).toBe("Ana Pérez");
      expect(resultado.data.correo).toBe("ana@empresa.com");
    }
  });

  it("pide un correo con formato", () => {
    const resultado = esquemaUsuario.safeParse({ ...VALIDO, correo: "ana@" });
    expect(resultado.success).toBe(false);
  });

  it("pide nombre, rol y sucursal", () => {
    const resultado = esquemaUsuario.safeParse({
      ...VALIDO,
      nombre: " ",
      rolId: "",
      sucursalId: "",
    });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      const campos = resultado.error.issues.map((issue) => issue.path[0]);
      expect(campos).toEqual(expect.arrayContaining(["nombre", "rolId", "sucursalId"]));
    }
  });
});
