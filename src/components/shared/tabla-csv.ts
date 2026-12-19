import type { ColumnDef, RowData } from "@tanstack/react-table";

import { aCsv, type Celda } from "@/nucleo/csv";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Encabezado de la columna en el CSV. */
    etiquetaCsv?: string;
    /**
     * Valor de la columna en el CSV (crudo: sin símbolo ni separador de miles).
     * Recibe la fila y, si la columna tiene accessor, su valor.
     */
    valorCsv?: (fila: TData, valor?: TValue) => Celda;
    /** Alinea la columna a la derecha (importes y cantidades). */
    alinear?: "derecha";
    /** Texto libre: la columna envuelve con un ancho máximo en vez de ensanchar la tabla. */
    textoLargo?: true;
  }
}

interface ColumnaExportable<T> {
  encabezado: string;
  valor: (fila: T) => Celda;
}

function aCelda(valor: unknown): Celda {
  if (typeof valor === "string" || typeof valor === "number") {
    return valor;
  }
  return valor === null || valor === undefined ? "" : String(valor);
}

function columnaExportable<T>(columna: ColumnDef<T>): ColumnaExportable<T> | undefined {
  const meta = columna.meta;
  const clave = "accessorKey" in columna ? String(columna.accessorKey) : undefined;
  const funcion = "accessorFn" in columna ? columna.accessorFn : undefined;
  const encabezado =
    meta?.etiquetaCsv ??
    (typeof columna.header === "string" ? columna.header : undefined) ??
    columna.id ??
    clave;
  const accessor: ((fila: T) => unknown) | undefined =
    clave !== undefined
      ? (fila) => (fila as Record<string, unknown>)[clave]
      : funcion
        ? (fila) => funcion(fila, 0)
        : undefined;
  if (encabezado === undefined) {
    return undefined;
  }
  const { valorCsv } = meta ?? {};
  if (valorCsv) {
    return { encabezado, valor: (fila) => valorCsv(fila, accessor?.(fila)) };
  }
  if (accessor) {
    return { encabezado, valor: (fila) => aCelda(accessor(fila)) };
  }
  return undefined;
}

/**
 * CSV de las filas con las columnas de la tabla: encabezado de `etiquetaCsv`
 * (o del texto del encabezado), valor de `valorCsv` (o del accessor), y omite
 * las columnas sin valor exportable (acciones, por ejemplo).
 */
export function filasACsv<T>(
  columnas: readonly ColumnDef<T>[],
  filas: readonly T[],
): string {
  const exportables = columnas
    .map((columna) => columnaExportable(columna))
    .filter((columna): columna is ColumnaExportable<T> => columna !== undefined);
  return aCsv(
    exportables.map((columna) => columna.encabezado),
    filas.map((fila) => exportables.map((columna) => columna.valor(fila))),
  );
}
