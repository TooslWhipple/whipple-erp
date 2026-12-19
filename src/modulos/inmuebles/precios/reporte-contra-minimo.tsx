"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ChartColumn } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaBarras,
  MoneyAmount,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { ETIQUETA_GIRO } from "../dominio/ocupacion";
import {
  ETIQUETA_RANGO_RENTA,
  MARGEN_AJUSTADO,
  TONO_RANGO_RENTA,
} from "../dominio/rentas";
import type { FilaReporteLocal, FilaReportePlaza } from "./agregados";

const columnasPlaza: ColumnDef<FilaReportePlaza>[] = [
  {
    id: "plaza",
    header: "Plaza",
    accessorFn: (f) => f.plaza.nombre,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-texto">
          {row.original.plaza.nombre}
        </span>
        <span className="truncate text-xs text-texto-secundario">
          {row.original.plaza.ciudad}
        </span>
      </span>
    ),
  },
  {
    id: "locales",
    header: "Locales",
    accessorFn: (f) => f.locales,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "precioPromedio",
    header: "Lista promedio",
    accessorFn: (f) => f.precioPromedio,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: {
      alinear: "derecha",
      etiquetaCsv: "Precio de lista promedio",
      valorCsv: (f) => Math.round(f.precioPromedio),
    },
  },
  {
    id: "minimoPromedio",
    header: "Mínimo promedio",
    accessorFn: (f) => f.minimoPromedio,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", valorCsv: (f) => Math.round(f.minimoPromedio) },
  },
  {
    id: "rentaPromedio",
    header: "Renta promedio",
    accessorFn: (f) => f.rentaPromedio,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: {
      alinear: "derecha",
      etiquetaCsv: "Renta contratada promedio",
      valorCsv: (f) => Math.round(f.rentaPromedio),
    },
  },
  {
    id: "margen",
    header: "Margen",
    accessorFn: (f) => f.margen,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatPorcentaje(getValue<number>())}</span>
    ),
    meta: {
      alinear: "derecha",
      etiquetaCsv: "Margen sobre mínimo",
      valorCsv: (f) => formatPorcentaje(f.margen),
    },
  },
  {
    id: "ajustados",
    header: "Ajustados",
    accessorFn: (f) => f.ajustados,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha", etiquetaCsv: "Locales ajustados" },
  },
];

const columnasLocal: ColumnDef<FilaReporteLocal>[] = [
  {
    id: "local",
    header: "Local",
    accessorFn: (f) => `${f.local.codigo} ${f.local.nombreComercial ?? ""}`,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="font-mono font-medium">{row.original.local.codigo}</span>
        <span className="truncate text-xs text-texto-secundario">
          {[
            row.original.local.nombreComercial,
            row.original.local.giro ? ETIQUETA_GIRO[row.original.local.giro] : undefined,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    ),
  },
  {
    id: "minimo",
    header: "Mínimo",
    accessorFn: (f) => f.local.precioMinimo,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  },
  {
    id: "renta",
    header: "Renta",
    accessorFn: (f) => f.rentaMensual,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  },
  {
    id: "margen",
    header: "Margen",
    accessorFn: (f) => f.margen,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatPorcentaje(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha", valorCsv: (f) => formatPorcentaje(f.margen) },
  },
  {
    id: "rango",
    header: "Rango",
    accessorFn: (f) => ETIQUETA_RANGO_RENTA[f.rango],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_RANGO_RENTA[row.original.rango]}
        etiqueta={ETIQUETA_RANGO_RENTA[row.original.rango]}
      />
    ),
  },
];

/**
 * Reporte «Precios contra mínimo» (decisión 10): margen de la renta contratada
 * sobre el mínimo por plaza, exportable a CSV; al abrir una plaza, por local
 * con su rango.
 */
export function ReporteContraMinimo({
  filas,
  cargando,
}: {
  filas: readonly FilaReportePlaza[];
  cargando: boolean;
}) {
  const [plazaId, setPlazaId] = useState<string | null>(null);
  // La plaza abierta deja de estarlo si sale del reporte (p. ej. al cambiar de sucursal).
  const abierta = filas.find((f) => f.plaza.id === plazaId);

  return (
    <div className="flex flex-col gap-6">
      <SectionCard titulo="Margen de la renta sobre el mínimo">
        {!cargando && filas.length === 0 ? (
          <EmptyState
            icono={ChartColumn}
            titulo="Sin plazas con locales rentados"
            descripcion="El reporte compara la renta contratada con el mínimo de cada local rentado."
          />
        ) : (
          <GraficaBarras
            datos={filas.map((f) => ({ plaza: f.plaza.nombre, margen: f.margen }))}
            claveX="plaza"
            series={[
              { clave: "margen", etiqueta: "Margen sobre mínimo", tono: "serie1" },
            ]}
            formatoValor={(n) => formatPorcentaje(n)}
            etiqueta={`Margen de la renta sobre el mínimo por plaza; ajustado es menos de ${formatPorcentaje(MARGEN_AJUSTADO, 0)}`}
            horizontal
            alto={Math.max(200, filas.length * 36)}
          />
        )}
      </SectionCard>
      <SectionCard titulo="Por plaza" sinPadding>
        <DataTable
          columnas={columnasPlaza}
          datos={[...filas]}
          cargando={cargando}
          idDeFila={(f) => f.plaza.id}
          filaActivaId={abierta?.plaza.id}
          onFilaClick={(f) => setPlazaId(f.plaza.id)}
          exportar={{ nombreArchivo: "precios-vs-minimo" }}
          ocultarEnMovil={["locales", "minimoPromedio"]}
        />
      </SectionCard>
      {abierta ? (
        <SectionCard titulo={`Locales rentados de ${abierta.plaza.nombre}`} sinPadding>
          <DataTable
            columnas={columnasLocal}
            datos={abierta.detalle}
            idDeFila={(f) => f.local.id}
            exportar={{ nombreArchivo: `precios-vs-minimo-${abierta.plaza.id}` }}
          />
        </SectionCard>
      ) : (
        <p className="text-sm text-texto-secundario">
          Elige una plaza para ver la renta contra el mínimo de cada local.
        </p>
      )}
    </div>
  );
}
