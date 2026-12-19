"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { History } from "lucide-react";

import {
  DataTable,
  EmptyState,
  MoneyAmount,
  StatusChip,
  type TonoChip,
} from "@/components/shared";
import { formatFecha, formatPorcentaje } from "@/nucleo/formato";

import type { EstadoCambio, OrigenCambio } from "../dominio/tipos";
import type { FilaCambioResuelto } from "./agregados";

const ETIQUETA_ESTADO: Record<Exclude<EstadoCambio, "PENDIENTE">, string> = {
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
};

const TONO_ESTADO: Record<Exclude<EstadoCambio, "PENDIENTE">, TonoChip> = {
  APROBADO: "verde",
  RECHAZADO: "rojo",
};

const ETIQUETA_ORIGEN: Record<OrigenCambio, string> = {
  ANUAL: "Actualización anual",
  LIBERACION: "Al liberar el local",
};

/** El estado de un cambio resuelto (nunca está pendiente). */
function estadoDe(fila: FilaCambioResuelto): Exclude<EstadoCambio, "PENDIENTE"> {
  return fila.cambio.estado === "RECHAZADO" ? "RECHAZADO" : "APROBADO";
}

const COLUMNAS: ColumnDef<FilaCambioResuelto>[] = [
  {
    id: "local",
    header: "Local",
    accessorFn: (f) => `${f.local.codigo} ${f.plaza.nombre}`,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="font-mono font-medium">{row.original.local.codigo}</span>
        <span className="truncate text-xs text-texto-secundario">
          {row.original.plaza.nombre}
        </span>
      </span>
    ),
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => ETIQUETA_ESTADO[estadoDe(f)],
    cell: ({ row }) => {
      const estado = estadoDe(row.original);
      return <StatusChip tono={TONO_ESTADO[estado]} etiqueta={ETIQUETA_ESTADO[estado]} />;
    },
  },
  {
    id: "lista",
    header: "Actual → propuesto",
    accessorFn: (f) => f.cambio.precioPropuesto,
    cell: ({ row }) => (
      <span className="inline-flex flex-wrap items-baseline justify-end gap-x-1.5">
        <span className="text-texto-secundario">
          <MoneyAmount valor={row.original.cambio.precioActual} />
        </span>
        <span aria-hidden className="text-texto-terciario">
          →
        </span>
        <span className="sr-only">a</span>
        <MoneyAmount valor={row.original.cambio.precioPropuesto} />
      </span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "variacion",
    header: "Variación",
    accessorFn: (f) => f.cambio.variacionPct,
    cell: ({ getValue }) => (
      <span className="tabular-nums">
        {formatPorcentaje(getValue<number>() / 100, 2)}
      </span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "anio",
    header: "Año",
    accessorFn: (f) => f.cambio.anio,
    cell: ({ row }) => (
      <span className="flex flex-col">
        <span className="tabular-nums">{row.original.cambio.anio}</span>
        <span className="text-xs text-texto-secundario">
          {ETIQUETA_ORIGEN[row.original.cambio.origen]}
        </span>
      </span>
    ),
  },
  {
    id: "resuelto",
    header: "Resuelto",
    accessorFn: (f) => f.cambio.actualizadoEn,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {formatFecha(row.original.cambio.actualizadoEn.slice(0, 10))}
      </span>
    ),
  },
  {
    id: "resolvio",
    header: "Resolvió",
    accessorFn: (f) => f.resolvio,
  },
  {
    id: "comentario",
    header: "Comentario",
    accessorFn: (f) => f.cambio.comentario ?? "",
    cell: ({ row }) =>
      row.original.cambio.comentario ? (
        <span className="line-clamp-2 text-texto-secundario">
          {row.original.cambio.comentario}
        </span>
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
  },
];

/**
 * Historial de cambios de precio: los aprobados (por una persona o por la
 * actualización automática) y los rechazados, del más reciente al más antiguo.
 */
export function HistorialDeCambios({
  filas,
  cargando,
}: {
  filas: readonly FilaCambioResuelto[];
  cargando: boolean;
}) {
  return (
    <DataTable
      columnas={COLUMNAS}
      datos={[...filas]}
      cargando={cargando}
      idDeFila={(f) => f.cambio.id}
      tamanoPagina={20}
      busqueda={{ marcador: "Buscar local, plaza o quien resolvió" }}
      exportar={{ nombreArchivo: "historial-de-cambios-de-precio" }}
      ocultarEnMovil={["anio", "resuelto", "resolvio", "comentario"]}
      vacio={
        <EmptyState
          icono={History}
          titulo="Sin cambios resueltos"
          descripcion="Los cambios de precio aprobados o rechazados aparecen aquí."
        />
      }
    />
  );
}
