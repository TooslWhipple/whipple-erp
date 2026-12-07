import { describe, expect, it } from "vitest";

import type { Categoria } from "../dominio/tipos";
import { datosDeCategoria, esquemaCategoria } from "./esquemas";

const EXISTENTE: Categoria = {
  id: "cat-0005",
  nombre: "Materiales de construcción",
  tipo: "EGRESO",
  clasificacion: "MATERIALES",
  activa: true,
  creadoEn: "2025-06-10T09:00:00",
  actualizadoEn: "2025-06-10T09:00:00",
};

describe("esquemaCategoria", () => {
  it("rechaza una categoría de egreso sin clasificación", () => {
    const resultado = esquemaCategoria([]).safeParse({
      nombre: "Renta de andamios",
      tipo: "EGRESO",
      clasificacion: null,
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]).toMatchObject({
      path: ["clasificacion"],
      message: "Elige la clasificación del gasto.",
    });
  });

  it("acepta una de egreso con clasificación", () => {
    const resultado = esquemaCategoria([]).safeParse({
      nombre: "Renta de andamios",
      tipo: "EGRESO",
      clasificacion: "OTROS",
    });
    expect(resultado.data).toEqual({
      nombre: "Renta de andamios",
      tipo: "EGRESO",
      clasificacion: "OTROS",
    });
  });

  it("una de ingreso con clasificación la descarta", () => {
    const resultado = esquemaCategoria([]).safeParse({
      nombre: "Venta de chatarra",
      tipo: "INGRESO",
      clasificacion: "MATERIALES",
    });
    expect(resultado.success).toBe(true);
    expect(resultado.data?.clasificacion).toBeUndefined();
    if (resultado.success) {
      expect("clasificacion" in datosDeCategoria(resultado.data)).toBe(true);
      expect(datosDeCategoria(resultado.data).clasificacion).toBeUndefined();
    }
  });

  it("no repite el nombre dentro del mismo tipo, salvo la propia categoría", () => {
    const repetida = {
      nombre: "materiales de construccion",
      tipo: "EGRESO" as const,
      clasificacion: "MATERIALES" as const,
    };
    expect(esquemaCategoria([EXISTENTE]).safeParse(repetida).success).toBe(false);
    expect(esquemaCategoria([EXISTENTE], "cat-0005").safeParse(repetida).success).toBe(
      true,
    );
    expect(
      esquemaCategoria([EXISTENTE]).safeParse({
        ...repetida,
        tipo: "INGRESO",
        clasificacion: null,
      }).success,
    ).toBe(true);
  });
});
