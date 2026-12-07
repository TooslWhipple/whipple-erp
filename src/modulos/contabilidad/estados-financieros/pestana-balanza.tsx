"use client";

import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Scale } from "lucide-react";

import { DataTable, EmptyState, MoneyAmount, StatusChip } from "@/components/shared";
import { cn } from "@/lib/utils";

import type { FilaBalanza } from "../dominio/balanza";
import { totalesDeBalanza } from "./agregados";

function importe(
  clave: "saldoInicial" | "cargos" | "abonos" | "saldoFinal",
  header: string,
) {
  return {
    id: clave,
    header,
    enableSorting: false,
    accessorFn: (fila: FilaBalanza) => fila[clave],
    cell: ({ row }: { row: { original: FilaBalanza } }) => (
      <MoneyAmount
        valor={row.original[clave]}
        className={row.original.nivel === 1 ? "font-medium" : undefined}
      />
    ),
    meta: { alinear: "derecha" as const },
  } satisfies ColumnDef<FilaBalanza>;
}

const COLUMNAS: ColumnDef<FilaBalanza>[] = [
  {
    id: "codigo",
    header: "Código",
    enableSorting: false,
    accessorFn: (fila) => fila.cuenta.codigo,
    cell: ({ row }) => (
      <span
        className={cn(
          "font-mono",
          row.original.nivel === 2 ? "pl-4 text-texto-secundario" : "font-medium",
        )}
      >
        {row.original.cuenta.codigo}
      </span>
    ),
  },
  {
    id: "cuenta",
    header: "Cuenta",
    enableSorting: false,
    accessorFn: (fila) => fila.cuenta.nombre,
    cell: ({ row }) => (
      <span className={row.original.nivel === 1 ? "font-medium" : undefined}>
        {row.original.cuenta.nombre}
      </span>
    ),
  },
  importe("saldoInicial", "Saldo inicial"),
  importe("cargos", "Cargos"),
  importe("abonos", "Abonos"),
  importe("saldoFinal", "Saldo final"),
];

/**
 * Balanza de comprobación del periodo, en orden de árbol, con los totales en
 * una franja aparte bajo la tabla. Solo lista cuentas con saldo o movimientos.
 */
export function PestanaBalanza({
  filas,
  todas,
  cargando,
  nombreArchivo,
  accionVacia,
}: {
  /** Las filas que se muestran (sin las cuentas en cero). */
  filas: FilaBalanza[];
  /** Todas las filas de la balanza, para los totales. */
  todas: readonly FilaBalanza[];
  cargando: boolean;
  nombreArchivo: string;
  /** Acción del estado vacío (ir a capturar), si el rol puede. */
  accionVacia?: ReactNode;
}) {
  const totales = totalesDeBalanza(todas);
  return (
    <div className="flex flex-col gap-3">
      <DataTable
        columnas={COLUMNAS}
        datos={filas}
        cargando={cargando}
        tamanoPagina={50}
        idDeFila={(fila) => fila.cuenta.id}
        exportar={{ nombreArchivo }}
        ocultarEnMovil={["saldoInicial"]}
        vacio={
          <EmptyState
            icono={Scale}
            titulo="Sin movimientos en el periodo"
            descripcion="Cuando haya pólizas aplicadas, la balanza mostrará los saldos de cada cuenta."
            accion={accionVacia}
          />
        }
      />
      <dl
        aria-label="Totales de la balanza"
        className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 rounded-lg border border-borde bg-superficie px-4 py-3 text-sm"
      >
        <div className="flex gap-2">
          <dt className="text-texto-secundario">Total de cargos</dt>
          <dd className="font-medium">
            <MoneyAmount valor={totales.cargos} />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-texto-secundario">Total de abonos</dt>
          <dd className="font-medium">
            <MoneyAmount valor={totales.abonos} />
          </dd>
        </div>
        <div>
          <StatusChip
            tono={totales.cuadra ? "verde" : "rojo"}
            etiqueta={totales.cuadra ? "Cuadrada" : "No cuadra"}
          />
        </div>
      </dl>
    </div>
  );
}
