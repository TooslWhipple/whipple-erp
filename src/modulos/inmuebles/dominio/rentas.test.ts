import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal } from "./fixtures";
import {
  cumplimientoPlan,
  margenSobreMinimo,
  rentaVsMinimo,
  rentasDeLocales,
} from "./rentas";

describe("renta contra mínimo", () => {
  it("una renta igual al mínimo sale EN_MINIMO", () => {
    expect(rentaVsMinimo(10_000, 10_000)).toEqual({
      diferencia: 0,
      diferenciaPct: 0,
      rango: "EN_MINIMO",
    });
  });

  it("una renta 5% sobre el mínimo sale HASTA_10", () => {
    expect(rentaVsMinimo(10_500, 10_000).rango).toBe("HASTA_10");
  });

  it("los demás rangos", () => {
    expect(rentaVsMinimo(9_999, 10_000).rango).toBe("BAJO_MINIMO");
    expect(rentaVsMinimo(10_499, 10_000).rango).toBe("HASTA_5");
    expect(rentaVsMinimo(11_000, 10_000).rango).toBe("MAS_10");
  });

  it("margen sobre el mínimo como fracción", () => {
    expect(margenSobreMinimo(11_000, 10_000)).toBeCloseTo(0.1);
    expect(margenSobreMinimo(5_000, 0)).toBe(0);
  });
});

describe("cumplimiento del plan", () => {
  it("contratada entre planeada, y el potencial con los disponibles a lista", () => {
    const ocupado = crearLocal({
      id: "loc-a",
      estatus: "OCUPADO",
      rentaPlaneada: 10_000,
    });
    const libre = crearLocal({
      id: "loc-b",
      precioVigente: 10_000,
      rentaPlaneada: 10_000,
    });
    const contrato = crearContrato({ localId: "loc-a", rentaMensual: 9_000 });
    const rentas = rentasDeLocales([ocupado, libre], [contrato], "2026-12-13");
    const resultado = cumplimientoPlan(rentas.ocupados, rentas.disponibles);
    expect(resultado.cumplimientoPct).toBeCloseTo(90);
    expect(resultado.potencialPct).toBeCloseTo(95);
  });

  it("sin renta planeada el cumplimiento es cero", () => {
    expect(cumplimientoPlan([]).cumplimientoPct).toBe(0);
  });
});
