import { describe, expect, it } from "vitest";

import {
  codigoEnUso,
  puedeActivarseSucursal,
  puedeDesactivarseEmpresa,
  puedeDesactivarseSucursal,
  rfcEnUso,
} from "./agregados";

const usuarios = [
  { sucursalId: "suc-001", activo: true },
  { sucursalId: "suc-001", activo: false },
  { sucursalId: "suc-002", activo: false },
];

describe("puedeDesactivarseSucursal", () => {
  it("niega la sucursal activa de la sesión", () => {
    const veredicto = puedeDesactivarseSucursal(
      { id: "suc-002" },
      { usuarios, sucursalActivaId: "suc-002" },
    );
    expect(veredicto.permitido).toBe(false);
    if (!veredicto.permitido) {
      expect(veredicto.motivos).toHaveLength(1);
    }
  });

  it("niega la que tiene usuarios activos", () => {
    const veredicto = puedeDesactivarseSucursal(
      { id: "suc-001" },
      { usuarios, sucursalActivaId: null },
    );
    expect(veredicto.permitido).toBe(false);
  });

  it("da los dos motivos cuando aplican ambos", () => {
    const veredicto = puedeDesactivarseSucursal(
      { id: "suc-001" },
      { usuarios, sucursalActivaId: "suc-001" },
    );
    expect(veredicto.permitido).toBe(false);
    if (!veredicto.permitido) {
      expect(veredicto.motivos).toHaveLength(2);
    }
  });

  it("permite una sucursal sin usuarios activos que no es la activa", () => {
    expect(
      puedeDesactivarseSucursal(
        { id: "suc-002" },
        { usuarios, sucursalActivaId: "suc-001" },
      ).permitido,
    ).toBe(true);
  });
});

describe("puedeDesactivarseEmpresa", () => {
  const sucursales = [
    { empresaId: "emp-001", activa: true },
    { empresaId: "emp-002", activa: false },
  ];

  it("niega una empresa con sucursales activas", () => {
    expect(puedeDesactivarseEmpresa({ id: "emp-001" }, sucursales).permitido).toBe(false);
  });

  it("permite una empresa solo con sucursales inactivas", () => {
    expect(puedeDesactivarseEmpresa({ id: "emp-002" }, sucursales).permitido).toBe(true);
  });
});

describe("puedeActivarseSucursal", () => {
  const empresas = [
    { id: "emp-001", activa: true },
    { id: "emp-002", activa: false },
  ];

  it("niega una sucursal de una empresa inactiva", () => {
    expect(puedeActivarseSucursal({ empresaId: "emp-002" }, empresas).permitido).toBe(
      false,
    );
  });

  it("permite una sucursal de una empresa activa", () => {
    expect(puedeActivarseSucursal({ empresaId: "emp-001" }, empresas).permitido).toBe(
      true,
    );
  });
});

describe("rfcEnUso", () => {
  const empresas = [{ id: "emp-001", rfc: "CDE200115AB3" }];

  it("detecta un RFC repetido en minúsculas y con espacios", () => {
    expect(rfcEnUso(" cde 200115 ab3 ", empresas)).toBe(true);
  });

  it("no cuenta a la propia empresa", () => {
    expect(rfcEnUso("CDE200115AB3", empresas, "emp-001")).toBe(false);
  });
});

describe("codigoEnUso", () => {
  const sucursales = [
    { id: "suc-001", codigo: "MTY" },
    { id: "suc-002", codigo: "GDL" },
  ];

  it("detecta un código repetido sin distinguir mayúsculas", () => {
    expect(codigoEnUso("mty", sucursales)).toBe(true);
  });

  it("no cuenta a la propia sucursal", () => {
    expect(codigoEnUso("MTY", sucursales, "suc-001")).toBe(false);
  });

  it("acepta un código nuevo", () => {
    expect(codigoEnUso("QRO", sucursales)).toBe(false);
  });
});
