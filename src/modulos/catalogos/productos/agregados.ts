import type { Producto, TipoProducto } from "../dominio/tipos";

export type FiltroTipo = "todos" | TipoProducto;
export type FiltroEstado = "todos" | "activos" | "inactivos";

/**
 * Margen sobre el precio: (precio − costo) / precio, como fracción. Sin precio
 * no hay margen que mostrar (`null`).
 */
export function margenDeProducto(
  producto: Pick<Producto, "precioVenta" | "costo">,
): number | null {
  return producto.precioVenta > 0
    ? (producto.precioVenta - producto.costo) / producto.precioVenta
    : null;
}

/** Productos que pasan los filtros de tipo y estado. */
export function filtrarProductos(
  productos: readonly Producto[],
  filtros: { tipo: FiltroTipo; estado: FiltroEstado },
): Producto[] {
  return productos.filter(
    (producto) =>
      (filtros.tipo === "todos" || producto.tipo === filtros.tipo) &&
      (filtros.estado === "todos" || (filtros.estado === "activos") === producto.activo),
  );
}

/** Conteo para las pestañas de tipo. */
export function conteoPorTipo(
  productos: readonly Producto[],
): Record<FiltroTipo, number> {
  const servicios = productos.filter((producto) => producto.tipo === "SERVICIO").length;
  return {
    todos: productos.length,
    PRODUCTO: productos.length - servicios,
    SERVICIO: servicios,
  };
}

export interface KpisProductos {
  activos: number;
  /** Servicios activos. */
  servicios: number;
  /** Promedio simple del margen de los activos con precio; `null` si no hay ninguno. */
  margenPromedio: number | null;
}

export function kpisProductos(productos: readonly Producto[]): KpisProductos {
  const activos = productos.filter((producto) => producto.activo);
  const margenes = activos
    .map(margenDeProducto)
    .filter((margen): margen is number => margen !== null);
  return {
    activos: activos.length,
    servicios: activos.filter((producto) => producto.tipo === "SERVICIO").length,
    margenPromedio:
      margenes.length === 0
        ? null
        : margenes.reduce((suma, margen) => suma + margen, 0) / margenes.length,
  };
}
