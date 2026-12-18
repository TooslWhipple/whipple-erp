import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { unCiclo } from "./fixtures";
import {
  alcanzaObjetivo,
  CLASE_POR_ZONA,
  consumoNormalPonderado,
  costoDeRacion,
  diaDelCiclo,
  mermaDePeso,
  toleranciaDeMerma,
} from "./parametros";

const HOY = "2026-12-07";

describe("parámetros de la engorda", () => {
  it("origen 300 y llegada 256 dan 14.67 % de merma", () => {
    expect(mermaDePeso(300, 256)).toBeCloseTo(0.1467, 4);
  });

  it("9 h dan 13 % de tolerancia, 14 h 14.5 % y 20 h no pasan de 14.5 %", () => {
    expect(toleranciaDeMerma(9)).toBeCloseTo(0.13, 10);
    expect(toleranciaDeMerma(14)).toBeCloseTo(0.145, 10);
    expect(toleranciaDeMerma(20)).toBeCloseTo(0.145, 10);
  });

  it("el día del ciclo cuenta desde el ingreso y no pasa del último", () => {
    expect(diaDelCiclo(unCiclo({ inicio: sumarDias(HOY, -49) }), HOY)).toBe(49);
    expect(
      diaDelCiclo(unCiclo({ inicio: sumarDias(HOY, -300), diasDelCiclo: 198 }), HOY),
    ).toBe(198);
    expect(diaDelCiclo(unCiclo({ inicio: sumarDias(HOY, 2) }), HOY)).toBe(0);
  });

  it("la clase sale de la zona: Norte es B y Bajío es C", () => {
    expect(CLASE_POR_ZONA.NORTE).toBe("B");
    expect(CLASE_POR_ZONA.BAJIO).toBe("C");
  });

  it("la ración cuesta el maíz por su factor", () => {
    expect(costoDeRacion(5)).toBeCloseTo(5.5, 10);
  });

  it("un margen de 7.5 % alcanza el objetivo de B y uno de 7.4 % no", () => {
    expect(alcanzaObjetivo(0.075, "B")).toBe(true);
    expect(alcanzaObjetivo(0.074, "B")).toBe(false);
  });

  it("el consumo normal ponderado de 198 días pesa cada fase por sus días", () => {
    expect(consumoNormalPonderado(198)).toBe((14 * 10 + 60 * 12 + 124 * 13) / 198);
    expect(consumoNormalPonderado(10)).toBe(10);
  });
});
