import type { Producto } from "@/modulos/catalogos";
import type { OrdenCompra } from "@/modulos/compras";
import { sumar } from "@/nucleo/dinero";

import type { FilaDeCatalogo } from "./tipos";

/*
 * Catálogo de artículos del proveedor (decisión 11 del sub-plan 10c, lógica
 * de `getCatalog` de foly): `Producto` no trae proveedor, así que el catálogo
 * es lo que le hemos pedido. Por producto de sus órdenes no canceladas, el
 * costo pactado en la orden más reciente, las piezas pedidas y recibidas y la
 * fecha de su última orden. Las partidas sin producto no entran.
 */

/** Las órdenes del proveedor no canceladas, de la más reciente a la más antigua (a igual fecha, por folio). */
function ordenesVigentes(
  ordenes: readonly OrdenCompra[],
  proveedorId: string,
): OrdenCompra[] {
  return ordenes
    .filter((orden) => orden.proveedorId === proveedorId && !orden.cancelada)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio));
}

export function catalogoDeProveedor(
  ordenes: readonly OrdenCompra[],
  productos: readonly Pick<Producto, "id" | "clave" | "descripcion" | "unidad">[],
  proveedorId: string,
): FilaDeCatalogo[] {
  const porId = new Map(productos.map((p) => [p.id, p]));
  const filas = new Map<string, FilaDeCatalogo>();
  for (const orden of ordenesVigentes(ordenes, proveedorId)) {
    for (const partida of orden.partidas) {
      if (!partida.productoId) continue;
      const previa = filas.get(partida.productoId);
      if (previa) {
        previa.piezasPedidas = sumar([previa.piezasPedidas, partida.cantidad]);
        previa.piezasRecibidas = sumar([
          previa.piezasRecibidas,
          partida.cantidadRecibida,
        ]);
        continue;
      }
      const producto = porId.get(partida.productoId);
      filas.set(partida.productoId, {
        productoId: partida.productoId,
        ...(producto ? { clave: producto.clave } : {}),
        descripcion: producto?.descripcion ?? partida.descripcion,
        unidad: producto?.unidad ?? partida.unidad,
        ultimoCosto: partida.costoUnitario,
        piezasPedidas: partida.cantidad,
        piezasRecibidas: partida.cantidadRecibida,
        ultimaOrden: orden.fecha,
      });
    }
  }
  return [...filas.values()].sort((a, b) => a.descripcion.localeCompare(b.descripcion));
}
