import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { cargarEntradaDeFichas } from "./carga";
import { armarFichas } from "./dominio/ficha";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("cargarEntradaDeFichas", () => {
  it("con la demo sembrada da una ficha por cliente, al menos 3 en riesgo y de cada clase", async () => {
    const entrada = await cargarEntradaDeFichas();
    const fichas = armarFichas(entrada, HOY);
    expect(fichas).toHaveLength(entrada.clientes.length);
    expect(
      fichas.filter((f) => f.situacion === "EN_RIESGO").length,
    ).toBeGreaterThanOrEqual(3);
    for (const clase of ["A", "B", "C"] as const) {
      expect(fichas.some((f) => f.clase === clase)).toBe(true);
    }
    expect(fichas.some((f) => f.clase === "SIN_HISTORIAL")).toBe(true);
    expect(entrada.cruces.length).toBeGreaterThan(0);
  });
});
