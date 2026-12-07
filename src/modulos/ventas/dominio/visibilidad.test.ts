import { describe, expect, it } from "vitest";

import {
  CUALQUIER_VENDEDOR,
  deVendedor,
  vendedorPorOmision,
  visiblesPara,
} from "./visibilidad";

const FILAS = [
  { id: "a", vendedorId: "usr-010" },
  { id: "b", vendedorId: "usr-011" },
  { id: "c", vendedorId: "usr-010" },
];

describe("visiblesPara", () => {
  it("sin usuario no se ve nada", () => {
    expect(visiblesPara(FILAS, undefined, false)).toEqual([]);
  });

  it("con ver-equipo se ve todo", () => {
    expect(visiblesPara(FILAS, "usr-011", true)).toEqual(FILAS);
  });

  it("sin ver-equipo, solo lo propio", () => {
    expect(visiblesPara(FILAS, "usr-010", false).map((f) => f.id)).toEqual(["a", "c"]);
  });
});

describe("deVendedor", () => {
  it("con CUALQUIER_VENDEDOR no filtra", () => {
    expect(deVendedor(FILAS, CUALQUIER_VENDEDOR)).toEqual(FILAS);
  });

  it("con un vendedor, solo lo suyo", () => {
    expect(deVendedor(FILAS, "usr-011").map((f) => f.id)).toEqual(["b"]);
  });
});

describe("vendedorPorOmision", () => {
  const vendedores = [
    { id: "usr-009", activo: false },
    { id: "usr-010", activo: true },
    { id: "usr-011", activo: true },
  ];

  it("si el usuario vende, es él", () => {
    expect(vendedorPorOmision(vendedores, "usr-011")).toBe("usr-011");
  });

  it("si no vende, el primer vendedor activo", () => {
    expect(vendedorPorOmision(vendedores, "usr-001")).toBe("usr-010");
  });
});
