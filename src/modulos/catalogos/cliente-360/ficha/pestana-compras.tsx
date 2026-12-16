"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ShoppingBag } from "lucide-react";

import { DataTable, EmptyState, MoneyAmount, StatusChip } from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { ETIQUETA_TIPO_COMPRA, enlaceDeCompra, type CompraDeCliente } from "../agregados";

/** Facturas, pedidos y cotizaciones del cliente, con enlace al documento cuando se puede abrir. */
export function PestanaCompras({ compras }: { compras: readonly CompraDeCliente[] }) {
  const conVentas = useSolucionActiva("ventas-y-crm");
  const { rol, sucursalActivaId } = useSesion();

  const columnas: ColumnDef<CompraDeCliente>[] = [
    {
      id: "tipo",
      header: "Documento",
      accessorFn: (compra) => ETIQUETA_TIPO_COMPRA[compra.tipo],
    },
    {
      id: "folio",
      header: "Folio",
      accessorFn: (compra) => compra.folio,
      cell: ({ row }) => {
        const enlace = enlaceDeCompra(
          row.original,
          conVentas,
          sucursalActivaId,
          (permiso) => puede(rol, permiso),
        );
        return enlace ? (
          <Link href={enlace} className="font-mono text-marca hover:underline">
            {row.original.folio}
          </Link>
        ) : (
          <span className="font-mono">{row.original.folio}</span>
        );
      },
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (compra) => compra.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (compra) => compra.estado,
      cell: ({ row }) => (
        <StatusChip tono={row.original.tono} etiqueta={row.original.estado} />
      ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (compra) => compra.total,
      cell: ({ row }) => <MoneyAmount valor={row.original.total} />,
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <DataTable
      columnas={columnas}
      datos={[...compras]}
      idDeFila={(compra) => `${compra.tipo}:${compra.id}`}
      tamanoPagina={10}
      exportar={{ nombreArchivo: "compras-del-cliente" }}
      vacio={
        <EmptyState
          icono={ShoppingBag}
          titulo="El cliente aún no tiene documentos de venta"
          descripcion="Sus cotizaciones, pedidos y facturas aparecerán aquí."
        />
      }
    />
  );
}
