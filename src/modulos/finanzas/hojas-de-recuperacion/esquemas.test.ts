import { describe, expect, it } from "vitest";

import { ETIQUETA_TIPO_HOJA, type TipoHoja } from "../dominio/hojas-recuperacion";
import {
  esquemaHoja,
  esquemaProgramar,
  hojaVacia,
  type HojaFormulario,
} from "./esquemas";

const TIPOS = Object.keys(ETIQUETA_TIPO_HOJA) as TipoHoja[];

/** Campos con control en el diálogo «Nueva hoja de recuperación», por tipo. */
const CAMPOS_VISIBLES: Record<TipoHoja, readonly (keyof HojaFormulario)[]> = {
  SALDO: ["tipo", "cuentaId", "origen", "concepto"],
  MERCANCIA: ["tipo", "cuentaId", "origen", "concepto", "monto"],
};

/** Lo que el usuario llena con los controles visibles de cada tipo. */
const CAPTURA: Record<TipoHoja, Partial<HojaFormulario>> = {
  SALDO: { cuentaId: "cxc-0006" },
  MERCANCIA: { cuentaId: "cxc-0006", concepto: "Minisplit 1 t", monto: 8_500 },
};

function rutasConError(valores: HojaFormulario): string[] {
  const resultado = esquemaHoja.safeParse(valores);
  return resultado.success
    ? []
    : resultado.error.issues.map((issue) => String(issue.path[0]));
}

describe("esquemaHoja con los valores por omisión del alta", () => {
  it.each(TIPOS)(
    "pasa en %s llenando solo los controles visibles de ese tipo",
    (tipo) => {
      const valores: HojaFormulario = { ...hojaVacia(), tipo, ...CAPTURA[tipo] };
      expect(rutasConError(valores)).toEqual([]);
    },
  );

  it.each(TIPOS)("en %s, todo error cae en un campo con control visible", (tipo) => {
    const vacia: HojaFormulario = { ...hojaVacia(), tipo };
    const conCuenta: HojaFormulario = { ...vacia, cuentaId: "cxc-0006" };
    for (const valores of [vacia, conCuenta]) {
      for (const ruta of rutasConError(valores)) {
        expect(CAMPOS_VISIBLES[tipo]).toContain(ruta);
      }
    }
  });

  it("una hoja de saldo ignora el valor del artículo vacío", () => {
    const valores: HojaFormulario = {
      ...hojaVacia(),
      tipo: "SALDO",
      cuentaId: "cxc-0018",
      concepto: "",
    };
    expect(valores.monto).toBeUndefined();
    expect(esquemaHoja.safeParse(valores).success).toBe(true);
  });

  it("una hoja de mercancía exige el artículo y su valor, con mensaje en español", () => {
    const resultado = esquemaHoja.safeParse({
      ...hojaVacia(),
      tipo: "MERCANCIA",
      cuentaId: "cxc-0006",
    });
    expect(resultado.success).toBe(false);
    const mensajes = Object.fromEntries(
      (resultado.error?.issues ?? []).map((issue) => [
        String(issue.path[0]),
        issue.message,
      ]),
    );
    expect(mensajes).toEqual({
      concepto: "Escribe el artículo que se va a recoger.",
      monto: "Escribe el valor del artículo.",
    });
  });

  it("una hoja de mercancía rechaza un valor de cero o negativo", () => {
    const base: HojaFormulario = {
      ...hojaVacia(),
      tipo: "MERCANCIA",
      cuentaId: "cxc-0006",
      concepto: "Minisplit 1 t",
    };
    expect(rutasConError({ ...base, monto: 0 })).toEqual(["monto"]);
    expect(rutasConError({ ...base, monto: -1 })).toEqual(["monto"]);
  });

  it("una hoja de mercancía rechaza un valor que no es número", () => {
    expect(
      rutasConError({
        ...hojaVacia(),
        tipo: "MERCANCIA",
        cuentaId: "cxc-0006",
        concepto: "Minisplit 1 t",
        monto: Number.NaN,
      }),
    ).toEqual(["monto"]);
  });
});

describe("esquemaProgramar con los valores por omisión del diálogo", () => {
  const omision = { fecha: "2026-12-16", responsable: "" };

  it("sin capturar, solo falla el responsable, que tiene control visible", () => {
    const resultado = esquemaProgramar.safeParse(omision);
    expect(resultado.error?.issues.map((issue) => issue.path[0])).toEqual([
      "responsable",
    ]);
  });

  it("pasa con la fecha de hoy y el responsable escrito", () => {
    expect(
      esquemaProgramar.safeParse({ ...omision, responsable: "Cobrador" }).success,
    ).toBe(true);
  });
});
