"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ClipboardList } from "lucide-react";

import { DataTable, EmptyState, SectionCard, StatusChip } from "@/components/shared";
import { formatFecha, formatKilos } from "@/nucleo/formato";

import { formatCo2e } from "./agregados";
import type { FilaDeServicio } from "./datos/lectura";
import { ETIQUETA_ESTADO_SERVICIO, TONO_ESTADO_SERVICIO } from "./dominio/trazabilidad";

const COLUMNAS: ColumnDef<FilaDeServicio>[] = [
  {
    id: "fecha",
    header: "Fecha",
    accessorFn: (f) => f.fecha,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
    ),
  },
  {
    id: "folio",
    header: "Folio",
    accessorFn: (f) => f.servicio.folio,
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => ETIQUETA_ESTADO_SERVICIO[f.servicio.estado],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_ESTADO_SERVICIO[row.original.servicio.estado]}
        etiqueta={ETIQUETA_ESTADO_SERVICIO[row.original.servicio.estado]}
      />
    ),
  },
  {
    id: "peso",
    header: "Peso",
    accessorFn: (f) => f.kg,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.kg > 0 ? formatKilos(row.original.kg) : "—"}
      </span>
    ),
  },
  {
    id: "co2e",
    header: "CO2e",
    accessorFn: (f) => f.co2eKg,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.co2eKg > 0 ? formatCo2e(row.original.co2eKg) : "—"}
      </span>
    ),
  },
];

/** «Servicios del mes»: fecha, folio, estado, peso y CO2e, con exportación a CSV. */
export function ServiciosDelMes({
  filas,
  cargando,
  nombreArchivo,
  seleccionadoId,
  onSeleccionar,
}: {
  filas: FilaDeServicio[];
  cargando: boolean;
  nombreArchivo: string;
  seleccionadoId?: string;
  onSeleccionar: (servicioId: string) => void;
}) {
  return (
    <SectionCard titulo="Servicios del mes" sinPadding>
      <DataTable
        columnas={COLUMNAS}
        datos={filas}
        cargando={cargando}
        tamanoPagina={10}
        exportar={{ nombreArchivo }}
        idDeFila={(f) => f.servicio.id}
        filaActivaId={seleccionadoId}
        onFilaClick={(f) => onSeleccionar(f.servicio.id)}
        ocultarEnMovil={["co2e"]}
        vacio={
          <EmptyState
            icono={ClipboardList}
            titulo="Sin servicios en el mes"
            descripcion="Programa uno con «Nuevo servicio»."
          />
        }
      />
    </SectionCard>
  );
}
