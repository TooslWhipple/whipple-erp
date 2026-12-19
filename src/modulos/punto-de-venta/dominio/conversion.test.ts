import { describe, expect, it } from "vitest";

import {
  DESVIO_MAXIMO_SIMULADO,
  TOLERANCIA_DE_PESO,
  convertirCantidad,
  diferenciaDePeso,
  estadoDePeso,
  pesoRealSimulado,
  pesoTeorico,
  unidadDeMostrador,
  unidadesDeConversion,
} from "./conversion";
import { unPeso } from "./fixtures";

const VARILLA = { kgPorPieza: 8.9, metrosPorPieza: 12 };

describe("conversión de unidades", () => {
  it("25 piezas son 222.5 kg y 300 m, y 100 kg son 12 piezas (11.24 sube a 12)", () => {
    expect(convertirCantidad(25, "PZA", "KG", VARILLA)).toBe(222.5);
    expect(convertirCantidad(25, "PZA", "ML", VARILLA)).toBe(300);
    expect(convertirCantidad(100, "KG", "PZA", VARILLA)).toBe(12);
    expect(convertirCantidad(36, "ML", "KG", VARILLA)).toBe(26.7);
    expect(convertirCantidad(7, "PZA", "PZA", undefined)).toBe(7);
  });

  it("sin metros por pieza no convierte a metros, y sin equivalencia no convierte a kilos", () => {
    expect(convertirCantidad(10, "PZA", "ML", { kgPorPieza: 1 })).toBeUndefined();
    expect(convertirCantidad(10, "PZA", "KG", undefined)).toBeUndefined();
  });

  it("un cable en metros pesa 50 × kg por metro y no se pide en «pieza»", () => {
    const cable = { kgPorPieza: 0.036, metrosPorPieza: 1 };
    expect(convertirCantidad(50, "ML", "KG", cable)).toBe(1.8);
    expect(unidadesDeConversion("ML", cable)).toEqual(["KG", "ML"]);
    expect(
      pesoTeorico(
        [{ productoId: "cable", cantidad: 50 }],
        [unPeso({ productoId: "cable", ...cable })],
      ),
    ).toBe(1.8);
  });

  it("ofrece la unidad propia y las de su equivalencia; sin unidad de mostrador, ninguna", () => {
    expect(unidadesDeConversion("PZA", VARILLA)).toEqual(["PZA", "KG", "ML"]);
    expect(unidadesDeConversion("PZA", undefined)).toEqual(["PZA"]);
    expect(unidadesDeConversion("KG", { kgPorPieza: 1 })).toEqual(["KG"]);
    expect(unidadesDeConversion("M3", VARILLA)).toEqual([]);
    expect(unidadDeMostrador("SERVICIO")).toBeUndefined();
  });
});

describe("báscula", () => {
  it("el peso teórico suma cantidad por kilos por pieza y deja fuera lo que no tiene peso", () => {
    const pesos = [
      unPeso({ productoId: "varilla", ...VARILLA }),
      unPeso({ productoId: "alambre", kgPorPieza: 1 }),
    ];
    expect(
      pesoTeorico(
        [
          { productoId: "varilla", cantidad: 25 },
          { productoId: "alambre", cantidad: 12.5 },
          { productoId: "cemento", cantidad: 10 },
        ],
        pesos,
      ),
    ).toBe(235);
  });

  it("el peso real simulado es determinista, cambia con la semilla y no pasa del desvío máximo", () => {
    expect(pesoRealSimulado(1_000, "VM-1")).toBe(pesoRealSimulado(1_000, "VM-1"));
    expect(pesoRealSimulado(1_000, "VM-1")).not.toBe(pesoRealSimulado(1_000, "VM-2"));
    for (let lectura = 0; lectura < 50; lectura++) {
      const real = pesoRealSimulado(1_838.4, "pedido", lectura);
      expect(Math.abs(diferenciaDePeso(1_838.4, real))).toBeLessThanOrEqual(
        DESVIO_MAXIMO_SIMULADO + 1e-6,
      );
    }
  });

  it("entre las lecturas 0 a 9 de una misma semilla hay al menos una para revisar y una dentro", () => {
    const estados = Array.from({ length: 10 }, (_, lectura) =>
      estadoDePeso(1_000, pesoRealSimulado(1_000, "pedido", lectura)),
    );
    expect(estados).toContain("REVISAR");
    expect(estados).toContain("DENTRO");
  });

  it("1 838.4 kg contra 1 846.2 kg (0.4 %) es dentro; contra 1 870 kg es revisar", () => {
    expect(TOLERANCIA_DE_PESO).toBe(0.01);
    expect(estadoDePeso(1_838.4, 1_846.2)).toBe("DENTRO");
    expect(estadoDePeso(1_838.4, 1_870)).toBe("REVISAR");
    expect(diferenciaDePeso(0, 5)).toBe(0);
  });
});
