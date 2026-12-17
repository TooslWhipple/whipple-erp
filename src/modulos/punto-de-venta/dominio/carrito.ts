import { redondearCantidad } from "@/modulos/inventario";

import type { LineaDeMostrador } from "./venta";

/*
 * Carrito del mostrador y de la venta rápida (decisión 14 del sub-plan 14):
 * una línea por artículo, sin pasar de la existencia, y el atajo de teclado
 * del modo escaneo.
 */

export type LineaDeCarrito = Pick<LineaDeMostrador, "productoId" | "cantidad">;

/** ¿Aún cabe una unidad más del artículo en el carrito sin pasar de su existencia? */
export function cabeEnElCarrito(
  carrito: readonly LineaDeCarrito[],
  productoId: string,
  existencia: number,
): boolean {
  const actual = carrito.find((linea) => linea.productoId === productoId)?.cantidad ?? 0;
  return actual < existencia;
}

/**
 * Suma `cantidad` del artículo sin pasar de su existencia; sin existencia no
 * agrega nada. El mismo artículo dos veces suma en su línea.
 */
export function agregarAlCarrito(
  carrito: readonly LineaDeCarrito[],
  productoId: string,
  cantidad: number,
  existencia: number,
): LineaDeCarrito[] {
  if (!(cantidad > 0) || !cabeEnElCarrito(carrito, productoId, existencia)) {
    return [...carrito];
  }
  const actual = carrito.find((linea) => linea.productoId === productoId);
  const nueva = redondearCantidad(
    Math.min(existencia, (actual?.cantidad ?? 0) + cantidad),
  );
  return actual
    ? carrito.map((linea) =>
        linea.productoId === productoId ? { ...linea, cantidad: nueva } : linea,
      )
    : [...carrito, { productoId, cantidad: nueva }];
}

/** Fija la cantidad de una línea, sin pasar de la existencia; en cero o menos la quita. */
export function cambiarCantidad(
  carrito: readonly LineaDeCarrito[],
  productoId: string,
  cantidad: number,
  existencia: number,
): LineaDeCarrito[] {
  if (!(cantidad > 0)) return quitarDelCarrito(carrito, productoId);
  return carrito.map((linea) =>
    linea.productoId === productoId
      ? { ...linea, cantidad: redondearCantidad(Math.min(existencia, cantidad)) }
      : linea,
  );
}

export function quitarDelCarrito(
  carrito: readonly LineaDeCarrito[],
  productoId: string,
): LineaDeCarrito[] {
  return carrito.filter((linea) => linea.productoId !== productoId);
}

/** La tecla que prende el modo escaneo. */
export const TECLA_DE_ESCANEO = "e";

/**
 * ¿La tecla prende el modo escaneo? Solo la `E` sin Ctrl, Cmd ni Alt y fuera
 * de un campo de texto (ahí la `E` se escribe).
 */
export function esAtajoDeEscaneo(
  tecla: string,
  modificadores: { ctrl: boolean; meta: boolean; alt: boolean },
  enCampoDeTexto: boolean,
): boolean {
  return (
    tecla.toLowerCase() === TECLA_DE_ESCANEO &&
    !modificadores.ctrl &&
    !modificadores.meta &&
    !modificadores.alt &&
    !enCampoDeTexto
  );
}
