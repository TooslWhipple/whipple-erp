import { describe, expect, it } from "vitest";

import { crearPrng, semillaDeTexto } from "./prng";

describe("crearPrng", () => {
  it("misma semilla, misma secuencia", () => {
    const a = crearPrng(42);
    const b = crearPrng(42);
    expect([a.siguiente(), a.siguiente(), a.siguiente()]).toEqual([
      b.siguiente(),
      b.siguiente(),
      b.siguiente(),
    ]);
  });

  it("entero queda en el rango inclusivo", () => {
    const prng = crearPrng(7);
    for (let i = 0; i < 500; i++) {
      const n = prng.entero(3, 5);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
  });

  it("barajar conserva los elementos y no muta el original", () => {
    const original = [1, 2, 3, 4, 5];
    const barajado = crearPrng(1).barajar(original);
    expect([...barajado].sort()).toEqual(original);
    expect(original).toEqual([1, 2, 3, 4, 5]);
  });

  it("elegir y prob son deterministas", () => {
    const a = crearPrng(9);
    const b = crearPrng(9);
    expect(a.elegir(["x", "y", "z"])).toBe(b.elegir(["x", "y", "z"]));
    expect(a.prob(0.5)).toBe(b.prob(0.5));
  });
});

describe("semillaDeTexto", () => {
  it("es estable para el mismo texto", () => {
    expect(semillaDeTexto("A-2026-0001")).toBe(semillaDeTexto("A-2026-0001"));
  });

  it("distingue textos distintos", () => {
    expect(semillaDeTexto("A-2026-0001")).not.toBe(semillaDeTexto("A-2026-0002"));
  });

  it("devuelve un entero sin signo de 32 bits", () => {
    const semilla = semillaDeTexto("cualquier cosa");
    expect(Number.isInteger(semilla)).toBe(true);
    expect(semilla).toBeGreaterThanOrEqual(0);
    expect(semilla).toBeLessThan(2 ** 32);
  });
});
