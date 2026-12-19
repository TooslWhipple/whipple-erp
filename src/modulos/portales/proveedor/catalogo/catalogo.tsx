"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Boxes } from "lucide-react";

import { DataTable, EmptyState, MoneyAmount } from "@/components/shared";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatFecha, formatNumero } from "@/nucleo/formato";

import { MarcoDelPortal } from "../comun/piezas";
import { usePortal } from "../comun/use-portal";
import type { FilaDeCatalogo } from "../dominio/tipos";

const COLUMNAS: ColumnDef<FilaDeCatalogo>[] = [
  {
    id: "clave",
    header: "Clave",
    accessorFn: (a) => a.clave ?? "",
    cell: ({ getValue }) =>
      getValue<string>() ? (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
  },
  {
    id: "descripcion",
    header: "Artículo",
    accessorFn: (a) => a.descripcion,
    cell: ({ getValue }) => <span className="block truncate">{getValue<string>()}</span>,
  },
  {
    id: "unidad",
    header: "Unidad",
    accessorFn: (a) => ETIQUETA_UNIDAD[a.unidad],
  },
  {
    id: "costo",
    header: "Último costo pactado",
    accessorFn: (a) => a.ultimoCosto,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  },
  {
    id: "pedidas",
    header: "Pedidas",
    accessorFn: (a) => a.piezasPedidas,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "recibidas",
    header: "Recibidas",
    accessorFn: (a) => a.piezasRecibidas,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "ultimaOrden",
    header: "Última orden",
    accessorFn: (a) => a.ultimaOrden,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFecha(getValue<string>())}
      </span>
    ),
  },
];

/**
 * Catálogo de artículos del proveedor (decisión 11): lo que le hemos pedido,
 * con el último costo pactado, las piezas pedidas y recibidas y la fecha de
 * su última orden.
 */
export function CatalogoDelPortal() {
  const portal = usePortal();
  return (
    <MarcoDelPortal
      portal={portal}
      titulo="Catálogo de artículos"
      descripcion="Los artículos que te hemos pedido y su último costo pactado."
      conteo={(datos) => datos.catalogo.length}
    >
      {(datos) => (
        <DataTable
          columnas={COLUMNAS}
          datos={datos.catalogo}
          idDeFila={(a) => a.productoId}
          busqueda={{ marcador: "Buscar por clave o artículo" }}
          exportar={{ nombreArchivo: "mi-catalogo-de-articulos" }}
          ocultarEnMovil={["unidad", "recibidas", "ultimaOrden"]}
          vacio={
            <EmptyState
              icono={Boxes}
              titulo="Sin artículos todavía"
              descripcion="Los artículos de tus órdenes de compra aparecen aquí."
            />
          }
        />
      )}
    </MarcoDelPortal>
  );
}
