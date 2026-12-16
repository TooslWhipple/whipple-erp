import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal } from "../dominio/fixtures";
import type { RegistroPrecio } from "../dominio/tipos";
import { categoriaFotoDe, historialDePrecios, margenesDeLocal } from "./agregados-local";

function par(
  fecha: string,
  lista: number,
  minimo: number,
  motivo = `Actualización ${fecha.slice(0, 4)}`,
): RegistroPrecio[] {
  return [
    { fecha, precio: lista, motivo, concepto: "LISTA" },
    { fecha, precio: minimo, motivo, concepto: "MINIMO" },
  ];
}

describe("historial de precios", () => {
  it("sale en orden de año con el incremento de cada paso", () => {
    const historial = [
      ...par("2025-01-01", 10_816, 9_734),
      ...par("2023-01-01", 10_000, 9_000, "Alta del local"),
      ...par("2024-01-01", 10_400, 9_360),
    ];
    expect(
      historialDePrecios(historial).map((e) => [
        e.anio,
        e.lista,
        e.minimo,
        e.incrementoPct,
      ]),
    ).toEqual([
      [2023, 10_000, 9_000, null],
      [2024, 10_400, 9_360, 4],
      [2025, 10_816, 9_734, 4],
    ]);
  });

  it("un cambio de mínimo solo es su propio evento y conserva la lista", () => {
    const historial: RegistroPrecio[] = [
      ...par("2023-01-01", 10_000, 9_000, "Alta del local"),
      {
        fecha: "2023-06-01",
        precio: 8_800,
        motivo: "Cambio de mínimo",
        concepto: "MINIMO",
      },
    ];
    expect(historialDePrecios(historial).at(-1)).toMatchObject({
      lista: 10_000,
      minimo: 8_800,
      incrementoPct: null,
    });
  });

  it("los pasos de una liberación del mismo día salen uno por año", () => {
    const historial = [
      ...par("2023-01-01", 10_000, 9_000, "Alta del local"),
      ...par("2026-12-13", 10_400, 9_360, "Repricing al liberar: 2024"),
      ...par("2026-12-13", 10_816, 9_734, "Repricing al liberar: 2025"),
    ];
    expect(historialDePrecios(historial).map((e) => e.motivo)).toEqual([
      "Alta del local",
      "Repricing al liberar: 2024",
      "Repricing al liberar: 2025",
    ]);
  });
});

describe("ficha del local", () => {
  it("las fotos son del giro o de local vacío", () => {
    expect(categoriaFotoDe({ giro: "salud" })).toBe("local-salud");
    expect(categoriaFotoDe({})).toBe("local-vacio");
  });

  it("margen de la lista y, si está rentado, la renta contra el mínimo", () => {
    const libre = crearLocal();
    expect(margenesDeLocal(libre, undefined).margenLista).toBeCloseTo(1_000 / 9_000);
    expect(margenesDeLocal(libre, undefined).renta).toBeNull();
    const rentado = crearLocal({ estatus: "OCUPADO" });
    expect(
      margenesDeLocal(rentado, crearContrato({ rentaMensual: 9_000 })).renta,
    ).toMatchObject({
      rango: "EN_MINIMO",
      rentaMensual: 9_000,
    });
  });
});
