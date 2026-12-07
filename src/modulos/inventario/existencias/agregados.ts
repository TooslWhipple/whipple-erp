import type { Producto } from "@/modulos/catalogos";
import { sumar } from "@/nucleo/dinero";

import { existencias } from "../dominio/existencias";
import type { Almacen, Existencia, MovimientoInventario } from "../dominio/tipos";

/** Renglón de la pantalla de existencias: la existencia con su producto y su almacén. */
export interface FilaExistencia {
  id: string;
  existencia: Existencia;
  producto: Producto | undefined;
  almacen: Almacen | undefined;
}

/**
 * Existencias por producto y almacén, opcionalmente de un solo almacén,
 * ordenadas por clave de producto y de almacén. Incluye las que quedaron en
 * cero, para poder abrir su kárdex.
 */
export function filasExistencias(
  movimientos: readonly MovimientoInventario[],
  productos: readonly Producto[],
  almacenes: readonly Almacen[],
  almacenId?: string,
): FilaExistencia[] {
  const porProducto = new Map(productos.map((p) => [p.id, p]));
  const porAlmacen = new Map(almacenes.map((a) => [a.id, a]));
  return existencias(
    almacenId === undefined
      ? movimientos
      : movimientos.filter((m) => m.almacenId === almacenId),
  )
    .map((existencia) => ({
      id: `${existencia.productoId}|${existencia.almacenId}`,
      existencia,
      producto: porProducto.get(existencia.productoId),
      almacen: porAlmacen.get(existencia.almacenId),
    }))
    .sort((a, b) => {
      const clave = (a.producto?.clave ?? "").localeCompare(
        b.producto?.clave ?? "",
        "es",
      );
      return clave !== 0
        ? clave
        : (a.almacen?.clave ?? "").localeCompare(b.almacen?.clave ?? "", "es");
    });
}

export interface KpisExistencias {
  valorTotal: number;
  productosConExistencia: number;
  /** Productos inventariables activos sin existencia en ningún almacén del alcance. */
  productosSinExistencia: number;
  /** Almacenes activos del alcance. */
  almacenes: number;
}

/** Indicadores de la pantalla, de todos los almacenes visibles o de uno. */
export function kpisExistencias(
  movimientos: readonly MovimientoInventario[],
  productos: readonly Producto[],
  almacenes: readonly Almacen[],
  almacenId?: string,
): KpisExistencias {
  const enAlcance =
    almacenId === undefined
      ? movimientos
      : movimientos.filter((m) => m.almacenId === almacenId);
  const vigentes = existencias(enAlcance).filter((e) => e.cantidad > 0);
  const conExistencia = new Set(vigentes.map((e) => e.productoId));
  return {
    valorTotal: sumar(vigentes.map((e) => e.valor)),
    productosConExistencia: conExistencia.size,
    productosSinExistencia: productos.filter(
      (p) => p.inventariable && p.activo && !conExistencia.has(p.id),
    ).length,
    almacenes: almacenes.filter(
      (a) => a.activo && (almacenId === undefined || a.id === almacenId),
    ).length,
  };
}

/** Valor del inventario de cada almacén. */
export function valorPorAlmacen(
  movimientos: readonly MovimientoInventario[],
): Map<string, number> {
  const valores = new Map<string, number[]>();
  for (const existencia of existencias(movimientos)) {
    valores.set(existencia.almacenId, [
      ...(valores.get(existencia.almacenId) ?? []),
      existencia.valor,
    ]);
  }
  return new Map([...valores].map(([almacenId, lista]) => [almacenId, sumar(lista)]));
}
