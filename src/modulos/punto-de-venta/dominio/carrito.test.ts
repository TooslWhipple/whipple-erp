import { describe, expect, it } from "vitest";

import {
  agregarAlCarrito,
  cabeEnElCarrito,
  cambiarCantidad,
  esAtajoDeEscaneo,
  quitarDelCarrito,
} from "./carrito";

const SIN_MODIFICADORES = { ctrl: false, meta: false, alt: false };

describe("carrito", () => {
  it("agregar sin existencia no agrega", () => {
    expect(agregarAlCarrito([], "a", 1, 0)).toEqual([]);
  });

  it("cabe en el carrito mientras lo agregado no alcance la existencia", () => {
    const carrito = [{ productoId: "a", cantidad: 2 }];
    expect(cabeEnElCarrito(carrito, "a", 3)).toBe(true);
    expect(cabeEnElCarrito(carrito, "a", 2)).toBe(false);
    expect(cabeEnElCarrito(carrito, "b", 1)).toBe(true);
    expect(cabeEnElCarrito([], "b", 0)).toBe(false);
  });

  it("el mismo artículo dos veces suma en su línea sin pasar la existencia", () => {
    const una = agregarAlCarrito([], "a", 2, 3);
    expect(una).toEqual([{ productoId: "a", cantidad: 2 }]);
    const dos = agregarAlCarrito(una, "a", 2, 3);
    expect(dos).toEqual([{ productoId: "a", cantidad: 3 }]);
    expect(agregarAlCarrito(dos, "b", 1.25, 10)).toEqual([
      { productoId: "a", cantidad: 3 },
      { productoId: "b", cantidad: 1.25 },
    ]);
  });

  it("cambiar la cantidad respeta la existencia y en cero quita; quitar lo saca", () => {
    const carrito = [
      { productoId: "a", cantidad: 2 },
      { productoId: "b", cantidad: 1 },
    ];
    expect(cambiarCantidad(carrito, "a", 9, 5)[0].cantidad).toBe(5);
    expect(cambiarCantidad(carrito, "a", 0, 5)).toEqual([
      { productoId: "b", cantidad: 1 },
    ]);
    expect(quitarDelCarrito(carrito, "b")).toEqual([{ productoId: "a", cantidad: 2 }]);
  });
});

describe("atajo de escaneo", () => {
  it("la E fuera de un campo de texto lo prende, en mayúscula o minúscula", () => {
    expect(esAtajoDeEscaneo("e", SIN_MODIFICADORES, false)).toBe(true);
    expect(esAtajoDeEscaneo("E", SIN_MODIFICADORES, false)).toBe(true);
  });

  it("no dispara dentro de un campo de texto, con Ctrl o Cmd+E, ni con otra tecla", () => {
    expect(esAtajoDeEscaneo("e", SIN_MODIFICADORES, true)).toBe(false);
    expect(esAtajoDeEscaneo("e", { ...SIN_MODIFICADORES, ctrl: true }, false)).toBe(
      false,
    );
    expect(esAtajoDeEscaneo("e", { ...SIN_MODIFICADORES, meta: true }, false)).toBe(
      false,
    );
    expect(esAtajoDeEscaneo("r", SIN_MODIFICADORES, false)).toBe(false);
  });
});
