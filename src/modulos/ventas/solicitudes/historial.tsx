"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { History } from "lucide-react";

import { DataTable, EmptyState, MoneyAmount } from "@/components/shared";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import type { FilaHistorial, FilaLineaHistorial } from "./agregados";

/** Historial de cotizaciones enviadas: totales por cotización y detalle por línea. */
export function HistorialCotizaciones({
  filas,
  lineas,
  nombreCliente,
  cargando,
}: {
  filas: FilaHistorial[];
  lineas: FilaLineaHistorial[];
  nombreCliente: ReadonlyMap<string, string>;
  cargando: boolean;
}) {
  const columnas: ColumnDef<FilaHistorial>[] = [
    {
      id: "folio",
      header: "Solicitud",
      accessorFn: (f) => f.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (f) => (f.clienteId ? (nombreCliente.get(f.clienteId) ?? "") : ""),
      cell: ({ getValue }) => (
        <span className="block truncate font-medium text-texto">
          {getValue<string>() || "—"}
        </span>
      ),
    },
    {
      id: "fecha",
      header: "Cotizada",
      accessorFn: (f) => f.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    { id: "moneda", header: "Moneda", accessorFn: (f) => f.moneda },
    {
      id: "margen",
      header: "Margen",
      accessorFn: (f) => f.margen,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatPorcentaje(row.original.margen, 0)}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "lineas",
      header: "Líneas",
      accessorFn: (f) => f.lineas,
      meta: { alinear: "derecha" },
    },
    {
      id: "venta",
      header: "Venta MXN",
      accessorFn: (f) => f.venta,
      cell: ({ row }) => <MoneyAmount valor={row.original.venta} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "ganancia",
      header: "Ganancia MXN",
      accessorFn: (f) => f.ganancia,
      cell: ({ row }) => <MoneyAmount valor={row.original.ganancia} />,
      meta: { alinear: "derecha" },
    },
  ];

  const columnasLinea: ColumnDef<FilaLineaHistorial>[] = [
    {
      id: "folio",
      header: "Solicitud",
      accessorFn: (l) => `${l.folio} · ${l.numeroPartida}`,
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {row.original.folio} · {row.original.numeroPartida}
        </span>
      ),
    },
    {
      id: "modelo",
      header: "Modelo",
      accessorFn: (l) => `${l.modelo} ${l.marca}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-medium text-texto">{row.original.modelo}</span>
          <span className="shrink-0 text-xs text-texto-secundario">
            {row.original.marca}
          </span>
        </div>
      ),
      meta: { etiquetaCsv: "Modelo", valorCsv: (l) => l.modelo },
    },
    { id: "proveedor", header: "Proveedor", accessorFn: (l) => l.proveedor },
    {
      id: "cantidad",
      header: "Cantidad",
      accessorFn: (l) => l.cantidad,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.cantidad)}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "precio",
      header: "Precio unitario",
      accessorFn: (l) => l.precioUnitario,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.precioUnitario} moneda={row.original.moneda} />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "subtotal",
      header: "Subtotal MXN",
      accessorFn: (l) => l.subtotal,
      cell: ({ row }) => <MoneyAmount valor={row.original.subtotal} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "ganancia",
      header: "Ganancia MXN",
      accessorFn: (l) => l.ganancia,
      cell: ({ row }) => <MoneyAmount valor={row.original.ganancia} />,
      meta: { alinear: "derecha" },
    },
  ];

  const vacio = (
    <EmptyState
      icono={History}
      titulo="Todavía no hay cotizaciones enviadas"
      descripcion="Cotiza una solicitud vigente y aquí verás su venta y su ganancia."
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <DataTable
        columnas={columnas}
        datos={filas}
        cargando={cargando}
        idDeFila={(f) => f.cotizacionId}
        busqueda={{ marcador: "Buscar por solicitud o cliente" }}
        exportar={{ nombreArchivo: "historial-cotizaciones" }}
        ocultarEnMovil={["moneda", "margen", "lineas"]}
        vacio={vacio}
      />
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          Detalle por línea
        </h2>
        <DataTable
          columnas={columnasLinea}
          datos={lineas}
          cargando={cargando}
          idDeFila={(l) => l.id}
          busqueda={{ marcador: "Buscar por modelo, marca o proveedor" }}
          exportar={{ nombreArchivo: "historial-lineas" }}
          ocultarEnMovil={["proveedor", "cantidad"]}
          vacio={vacio}
        />
      </section>
    </div>
  );
}
