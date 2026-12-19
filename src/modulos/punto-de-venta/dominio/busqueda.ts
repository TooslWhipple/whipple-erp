import type { Producto } from "@/modulos/catalogos";
import { normalizarBusqueda } from "@/nucleo/formato";

/*
 * Búsqueda de la venta rápida (decisión 14 del sub-plan 14): por clave o
 * descripción, sin acentos ni mayúsculas; el escaneo es la clave exacta.
 */

export interface ArticuloEncontrado {
  producto: Producto;
  existencia: number;
  enStock: boolean;
}

function seVende(producto: Producto): boolean {
  return producto.inventariable && producto.activo;
}

/** Los inventariables activos cuya clave o descripción contiene el texto, con su existencia. */
export function buscarArticulos(
  productos: readonly Producto[],
  existencias: ReadonlyMap<string, number>,
  texto: string,
): ArticuloEncontrado[] {
  const buscado = normalizarBusqueda(texto);
  return productos
    .filter(
      (producto) =>
        seVende(producto) &&
        normalizarBusqueda(`${producto.clave} ${producto.descripcion}`).includes(buscado),
    )
    .map((producto) => {
      const existencia = existencias.get(producto.id) ?? 0;
      return { producto, existencia, enStock: existencia > 0 };
    });
}

/** El artículo cuya clave coincide exacta con lo escaneado (sin importar mayúsculas ni espacios). */
export function articuloPorClave(
  productos: readonly Producto[],
  texto: string,
): Producto | undefined {
  const clave = normalizarBusqueda(texto);
  if (!clave) return undefined;
  return productos.find(
    (producto) => seVende(producto) && normalizarBusqueda(producto.clave) === clave,
  );
}

export interface ExistenciaDeSucursal {
  sucursalId: string;
  productoId: string;
  cantidad: number;
}

/** Las otras sucursales que tienen el producto, de mayor a menor existencia. */
export function existenciaEnOtrasTiendas(
  productoId: string,
  existenciasPorSucursal: readonly ExistenciaDeSucursal[],
  sucursalId: string,
): ExistenciaDeSucursal[] {
  return existenciasPorSucursal
    .filter(
      (existencia) =>
        existencia.productoId === productoId &&
        existencia.sucursalId !== sucursalId &&
        existencia.cantidad > 0,
    )
    .sort((a, b) => b.cantidad - a.cantidad);
}
