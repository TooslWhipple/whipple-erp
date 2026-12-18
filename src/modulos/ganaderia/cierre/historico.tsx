"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { History } from "lucide-react";

import { DataTable, EmptyState, SectionCard, StatusChip } from "@/components/shared";
import { formatCantidad, formatFecha, formatNumero } from "@/nucleo/formato";

import { ChipDeMargen, enPuntos } from "../comun/piezas";
import { filasDeHistorico, type FilaDeHistorico } from "../dominio/cierre";
import type { ProveedorDeGanado } from "../dominio/tipos";
import type { DatosDeCierre } from "./por-cerrar";

const SIN_PROYECCION = "Sin precio del maíz";

/** Diferencia en puntos con signo: "+1.2 puntos", "−0.8 puntos". */
function textoDeDiferencia(fraccion: number): string {
  const puntos = enPuntos(fraccion);
  const signo = puntos > 0 ? "+" : puntos < 0 ? "−" : "";
  return `${signo}${formatCantidad(Math.abs(puntos), "punto", "puntos")}`;
}

const COLUMNAS: ColumnDef<FilaDeHistorico>[] = [
  {
    id: "ciclo",
    header: "Ciclo",
    accessorFn: (f) => f.folio,
    cell: ({ row }) => (
      <span className="font-mono whitespace-nowrap tabular-nums">
        {row.original.folio}
      </span>
    ),
  },
  {
    id: "corral",
    header: "Corral",
    accessorFn: (f) => f.corral,
    cell: ({ row }) => (
      <span className="font-medium text-texto">{row.original.corral}</span>
    ),
  },
  { id: "proveedor", header: "Proveedor", accessorFn: (f) => f.proveedor },
  {
    id: "fecha",
    header: "Fecha de cierre",
    accessorFn: (f) => formatFecha(f.fecha),
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFecha(row.original.fecha)}
      </span>
    ),
  },
  {
    id: "cabezas",
    header: "Cabezas",
    accessorFn: (f) => f.cabezasEnRastro,
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatNumero(row.original.cabezasEnRastro)} de{" "}
        {formatNumero(row.original.cabezas)}
      </span>
    ),
    meta: { alinear: "derecha", etiquetaCsv: "Cabezas en rastro" },
  },
  {
    id: "margen",
    header: "Margen real",
    accessorFn: (f) => enPuntos(f.margenReal),
    cell: ({ row }) => (
      <ChipDeMargen margen={row.original.margenReal} clase={row.original.clase} />
    ),
    meta: { etiquetaCsv: "Margen real (%)" },
  },
  {
    id: "contraReal",
    header: "Proyección contra real",
    accessorFn: (f) =>
      f.contraReal === undefined ? SIN_PROYECCION : enPuntos(f.contraReal),
    cell: ({ row }) =>
      row.original.contraReal === undefined ? (
        <StatusChip tono="neutro" etiqueta={SIN_PROYECCION} />
      ) : (
        <span className="whitespace-nowrap tabular-nums">
          {textoDeDiferencia(row.original.contraReal)}
        </span>
      ),
    meta: { alinear: "derecha", etiquetaCsv: "Proyección contra real (puntos)" },
  },
];

/**
 * Vista «Histórico» del cierre de ciclo (paso 6 del sub-plan 19b): los
 * ciclos cerrados del más reciente al más antiguo, con su margen real contra
 * el objetivo de su clase y la proyección contra real, en puntos.
 */
export function VistaHistorico({
  datos,
  proveedores,
  listo,
}: {
  datos: DatosDeCierre;
  proveedores: readonly ProveedorDeGanado[];
  listo: boolean;
}) {
  const filas = listo ? filasDeHistorico({ ...datos, proveedores }) : [];

  if (listo && filas.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          icono={History}
          titulo="Sin ciclos cerrados"
          descripcion="Cuando cierres un ciclo, aquí verás su margen real contra lo proyectado."
        />
      </SectionCard>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <SectionCard sinPadding>
        <DataTable
          columnas={COLUMNAS}
          datos={filas}
          cargando={!listo}
          busqueda={{ marcador: "Buscar por ciclo, corral, proveedor o fecha" }}
          exportar={{ nombreArchivo: "historico-de-ciclos" }}
          idDeFila={(f) => f.cicloId}
          ocultarEnMovil={["cabezas", "margen", "contraReal"]}
        />
      </SectionCard>
      <p className="text-xs text-texto-terciario">Los cierres se guardan para siempre.</p>
    </div>
  );
}
