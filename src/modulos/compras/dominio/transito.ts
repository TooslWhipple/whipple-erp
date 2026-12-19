import { claveDeTransito, redondearCantidad } from "@/modulos/inventario";

import { pendientePorRecibir } from "./compras";
import type { OrdenCompra } from "./tipos";

/**
 * Lo que viene en camino de cada producto por sucursal: lo pendiente por
 * recibir (pedido menos recibido) de las partidas con producto de las órdenes
 * no canceladas. La llave es `claveDeTransito(sucursal de la orden, producto)`,
 * la misma con que la cobertura de inventario lee el mapa. Única regla del
 * tránsito: la usan Inventario visual, sus alertas y la Planeación MRP.
 */
export function enTransitoPorProducto(
  ordenes: readonly OrdenCompra[],
): Map<string, number> {
  const transito = new Map<string, number>();
  for (const orden of ordenes) {
    if (orden.cancelada) continue;
    const pendientes = pendientePorRecibir(orden);
    orden.partidas.forEach((partida, i) => {
      const pendiente = pendientes[i]?.pendiente ?? 0;
      if (!partida.productoId || pendiente <= 0) return;
      const clave = claveDeTransito(orden.sucursalId, partida.productoId);
      transito.set(clave, redondearCantidad((transito.get(clave) ?? 0) + pendiente));
    });
  }
  return transito;
}
