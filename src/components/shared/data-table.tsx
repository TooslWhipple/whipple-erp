"use client";

import { useId, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type FilterFn,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Download,
  Inbox,
  Search,
  SearchX,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { descargarArchivo } from "@/nucleo/csv";
import { formatNumero, normalizarBusqueda } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { EmptyState } from "./empty-state";
import { filasACsv } from "./tabla-csv";

const TAMANOS_PAGINA = [10, 20, 50] as const;
const FILAS_ESQUELETO = 6;

/** Búsqueda sin distinguir acentos ni mayúsculas, sobre el valor de cada columna. */
const buscarTexto: FilterFn<unknown> = (fila, columnaId, busqueda: string) => {
  const valor = fila.getValue<unknown>(columnaId);
  if (valor === null || valor === undefined) {
    return false;
  }
  return normalizarBusqueda(String(valor)).includes(normalizarBusqueda(busqueda));
};

export interface PropsDataTable<T> {
  columnas: ColumnDef<T>[];
  datos: T[];
  cargando?: boolean;
  /** Filas por página: 10, 20 o 50 (20 por defecto). */
  tamanoPagina?: number;
  busqueda?: { marcador: string };
  exportar?: { nombreArchivo: string };
  onFilaClick?: (fila: T) => void;
  idDeFila?: (fila: T) => string;
  /** Fila resaltada: la que tiene su detalle abierto. */
  filaActivaId?: string;
  /** Hay filtros externos activos: una tabla vacía dice "Sin resultados con estos filtros". */
  filtrosActivos?: boolean;
  onLimpiarFiltros?: () => void;
  /** Contenido cuando no hay ningún registro (por defecto, un estado vacío genérico). */
  vacio?: ReactNode;
  /** Ids de columnas que se ocultan bajo 1024 px. */
  ocultarEnMovil?: readonly string[];
}

/**
 * Tabla de datos: barra de herramientas (búsqueda y exportar), encabezado fijo,
 * filas del alto de la densidad, orden por columna, paginación y estados de
 * carga, vacío y sin resultados.
 */
export function DataTable<T>({
  columnas,
  datos,
  cargando,
  tamanoPagina = 20,
  busqueda,
  exportar,
  onFilaClick,
  idDeFila,
  filaActivaId,
  filtrosActivos,
  onLimpiarFiltros,
  vacio,
  ocultarEnMovil,
}: PropsDataTable<T>) {
  // TanStack Table devuelve funciones no memoizables: se excluye del React Compiler.
  "use no memo";
  const idFilasPorPagina = useId();
  const [orden, setOrden] = useState<SortingState>([]);
  const [texto, setTexto] = useState("");
  const [paginacion, setPaginacion] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: tamanoPagina,
  });

  const tabla = useReactTable({
    data: datos,
    columns: columnas,
    state: { sorting: orden, globalFilter: texto, pagination: paginacion },
    onSortingChange: setOrden,
    onPaginationChange: setPaginacion,
    globalFilterFn: buscarTexto as FilterFn<T>,
    getRowId: idDeFila ? (fila) => idDeFila(fila) : undefined,
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const filtradas = tabla.getFilteredRowModel().rows;
  const totalPaginas = Math.max(1, tabla.getPageCount());
  // Si una escritura o un filtro dejó la página fuera de rango, se vuelve a la última.
  if (paginacion.pageIndex >= totalPaginas) {
    setPaginacion({ ...paginacion, pageIndex: totalPaginas - 1 });
  }

  const filas = tabla.getRowModel().rows;
  const oculta = (id: string) => ocultarEnMovil?.includes(id) === true;
  const derecha = (id: string) =>
    tabla.getColumn(id)?.columnDef.meta?.alinear === "derecha";
  const largo = (id: string) => tabla.getColumn(id)?.columnDef.meta?.textoLargo === true;
  const columnasVisibles = tabla.getVisibleLeafColumns();

  const sinDatos = !cargando && datos.length === 0 && !filtrosActivos;
  const sinResultados = !cargando && !sinDatos && filtradas.length === 0;
  const desde =
    filtradas.length === 0 ? 0 : paginacion.pageIndex * paginacion.pageSize + 1;
  const hasta = Math.min(
    filtradas.length,
    (paginacion.pageIndex + 1) * paginacion.pageSize,
  );

  function buscar(valor: string) {
    setTexto(valor);
    setPaginacion((actual) => ({ ...actual, pageIndex: 0 }));
  }

  function limpiar() {
    buscar("");
    onLimpiarFiltros?.();
  }

  function exportarCsv() {
    if (!exportar) return;
    const contenido = filasACsv(
      columnas,
      filtradas.map((fila) => fila.original),
    );
    descargarArchivo(`${exportar.nombreArchivo}.csv`, contenido);
  }

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-borde bg-superficie">
      {busqueda || exportar ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-borde px-3 py-2">
          {busqueda ? (
            <div className="w-full max-w-xs">
              <InputGroup>
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label={busqueda.marcador}
                  placeholder={busqueda.marcador}
                  value={texto}
                  onChange={(evento) => buscar(evento.target.value)}
                />
              </InputGroup>
            </div>
          ) : null}
          {exportar ? (
            <Button
              variant="outline"
              className="ml-auto"
              onClick={exportarCsv}
              disabled={cargando || filtradas.length === 0}
            >
              <Download aria-hidden />
              Exportar
            </Button>
          ) : null}
        </div>
      ) : null}

      {sinDatos ? (
        (vacio ?? (
          <EmptyState
            icono={Inbox}
            titulo="Todavía no hay registros"
            descripcion="Cuando se registre el primero, aparecerá aquí."
          />
        ))
      ) : sinResultados ? (
        <EmptyState
          icono={SearchX}
          titulo="Sin resultados con estos filtros"
          descripcion="Prueba con otra búsqueda o quita los filtros."
          accion={
            <Button variant="outline" onClick={limpiar}>
              Limpiar filtros
            </Button>
          }
        />
      ) : (
        <div className="barra-visible max-h-[min(70dvh,760px)] overflow-auto">
          <Table desplazable={false}>
            <TableHeader className="sticky top-0 z-10">
              {tabla.getHeaderGroups().map((grupo) => (
                <TableRow key={grupo.id}>
                  {grupo.headers.map((encabezado) => {
                    const id = encabezado.column.id;
                    const ordenable = encabezado.column.getCanSort();
                    const sentido = encabezado.column.getIsSorted();
                    const contenido = encabezado.isPlaceholder
                      ? null
                      : flexRender(
                          encabezado.column.columnDef.header,
                          encabezado.getContext(),
                        );
                    return (
                      <TableHead
                        key={encabezado.id}
                        aria-sort={
                          sentido === "asc"
                            ? "ascending"
                            : sentido === "desc"
                              ? "descending"
                              : undefined
                        }
                        className={cn(
                          derecha(id) && "text-right",
                          oculta(id) && "max-lg:hidden",
                          largo(id) && "min-w-40 whitespace-normal",
                        )}
                      >
                        {ordenable && contenido !== null ? (
                          <button
                            type="button"
                            onClick={encabezado.column.getToggleSortingHandler()}
                            className={cn(
                              "-mx-1 inline-flex cursor-pointer items-center gap-1 rounded-md px-1 hover:text-texto",
                              derecha(id) && "flex-row-reverse",
                              sentido && "text-texto",
                            )}
                          >
                            {contenido}
                            {sentido === "asc" ? (
                              <ArrowUp aria-hidden className="size-3.5" />
                            ) : sentido === "desc" ? (
                              <ArrowDown aria-hidden className="size-3.5" />
                            ) : (
                              <ChevronsUpDown
                                aria-hidden
                                className="size-3.5 opacity-50"
                              />
                            )}
                          </button>
                        ) : (
                          contenido
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {cargando
                ? Array.from(
                    { length: Math.min(paginacion.pageSize, FILAS_ESQUELETO) },
                    (_, i) => (
                      <TableRow key={`esqueleto-${i}`} aria-hidden>
                        {columnasVisibles.map((columna) => (
                          <TableCell
                            key={columna.id}
                            className={cn(
                              oculta(columna.id) && "max-lg:hidden",
                              largo(columna.id) && "min-w-40 whitespace-normal",
                            )}
                          >
                            <Skeleton
                              className={cn(
                                "h-3.5",
                                derecha(columna.id) ? "ml-auto w-16" : "w-3/4",
                              )}
                            />
                          </TableCell>
                        ))}
                      </TableRow>
                    ),
                  )
                : filas.map((fila) => {
                    const activa = filaActivaId !== undefined && fila.id === filaActivaId;
                    return (
                      <TableRow
                        key={fila.id}
                        data-activa={activa}
                        tabIndex={onFilaClick ? 0 : undefined}
                        onClick={
                          onFilaClick ? () => onFilaClick(fila.original) : undefined
                        }
                        onKeyDown={
                          onFilaClick
                            ? (evento) => {
                                if (
                                  evento.key === "Enter" &&
                                  evento.target === evento.currentTarget
                                ) {
                                  onFilaClick(fila.original);
                                }
                              }
                            : undefined
                        }
                        className={cn(onFilaClick && "cursor-pointer")}
                      >
                        {fila.getVisibleCells().map((celda) => (
                          <TableCell
                            key={celda.id}
                            className={cn(
                              derecha(celda.column.id) && "text-right tabular-nums",
                              oculta(celda.column.id) && "max-lg:hidden",
                              largo(celda.column.id) && "min-w-40 whitespace-normal",
                            )}
                          >
                            {largo(celda.column.id) ? (
                              <div className="max-w-72">
                                {flexRender(
                                  celda.column.columnDef.cell,
                                  celda.getContext(),
                                )}
                              </div>
                            ) : (
                              flexRender(celda.column.columnDef.cell, celda.getContext())
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
            </TableBody>
          </Table>
        </div>
      )}

      {!sinDatos && !sinResultados ? (
        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borde px-3 py-2 text-xs text-texto-secundario">
          <span className="tabular-nums">
            {cargando
              ? "Cargando…"
              : `${formatNumero(desde)}–${formatNumero(hasta)} de ${formatNumero(filtradas.length)}`}
          </span>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span id={idFilasPorPagina}>Filas por página</span>
              <Select
                value={String(paginacion.pageSize)}
                onValueChange={(valor) =>
                  setPaginacion({ pageIndex: 0, pageSize: Number(valor) })
                }
              >
                <SelectTrigger
                  size="sm"
                  aria-labelledby={idFilasPorPagina}
                  className="w-16"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAMANOS_PAGINA.map((tamano) => (
                    <SelectItem key={tamano} value={String(tamano)}>
                      {tamano}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <span className="tabular-nums">
              Página {formatNumero(paginacion.pageIndex + 1)} de{" "}
              {formatNumero(totalPaginas)}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Página anterior"
                disabled={cargando || !tabla.getCanPreviousPage()}
                onClick={() => tabla.previousPage()}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Página siguiente"
                disabled={cargando || !tabla.getCanNextPage()}
                onClick={() => tabla.nextPage()}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
