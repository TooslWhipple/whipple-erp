"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { PackageCheck, PackageX } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import {
  ETIQUETA_DISPOSICION_DANO,
  ETIQUETA_ESTADO_CARGO,
  ETIQUETA_ESTATUS_DANO,
  ETIQUETA_PESTANA_DANO,
  ETIQUETA_TIPO_DANO,
  PESTANAS_DANO,
  TONO_ESTADO_CARGO,
  TONO_ESTATUS_DANO,
  type PestanaDano,
} from "@/modulos/inventario";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";

import { MarcoDelPortal } from "../comun/piezas";
import { usePortal } from "../comun/use-portal";
import type { FilaDeDano } from "../dominio/tipos";

const COLUMNAS: ColumnDef<FilaDeDano>[] = [
  {
    id: "folio",
    header: "Folio",
    accessorFn: (d) => d.folio,
    cell: ({ getValue }) => (
      <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
    ),
  },
  {
    id: "fecha",
    header: "Fecha",
    accessorFn: (d) => d.fecha,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFecha(getValue<string>())}
      </span>
    ),
  },
  {
    id: "producto",
    header: "Producto",
    accessorFn: (d) => `${d.clave ?? ""} ${d.producto}`,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-texto">{row.original.producto}</span>
        <span className="truncate text-xs text-texto-secundario">
          {row.original.clave ? `${row.original.clave} · ` : ""}
          {row.original.descripcion}
        </span>
      </span>
    ),
  },
  {
    id: "piezas",
    header: "Piezas",
    accessorFn: (d) => d.piezas,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "tipo",
    header: "Daño",
    accessorFn: (d) => ETIQUETA_TIPO_DANO[d.tipo],
  },
  {
    id: "disposicion",
    header: "Qué se hace",
    accessorFn: (d) => ETIQUETA_DISPOSICION_DANO[d.disposicion],
  },
  {
    id: "estatus",
    header: "Estatus",
    accessorFn: (d) => ETIQUETA_ESTATUS_DANO[d.estatus],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_ESTATUS_DANO[row.original.estatus]}
        etiqueta={ETIQUETA_ESTATUS_DANO[row.original.estatus]}
      />
    ),
  },
  {
    id: "cargo",
    header: "Cargo",
    accessorFn: (d) => d.cargo,
    cell: ({ row }) => (
      <span className="flex flex-col items-end gap-1">
        <MoneyAmount valor={row.original.cargo} />
        <StatusChip
          tono={TONO_ESTADO_CARGO[row.original.estadoCargo]}
          etiqueta={ETIQUETA_ESTADO_CARGO[row.original.estadoCargo]}
        />
      </span>
    ),
    meta: { alinear: "derecha" },
  },
];

/**
 * Mercancía dañada del proveedor: las tres tarjetas de la captura del 10,
 * las cinco pestañas y la tabla con el cargo y su estado. Con
 * `mercancia-danada` apagada, solo un aviso.
 */
export function DanosDelPortal() {
  const portal = usePortal();
  const [pestana, setPestana] = useState<PestanaDano>("TODOS");

  return (
    <MarcoDelPortal
      portal={portal}
      titulo="Mercancía dañada"
      descripcion="Lo que llegó dañado de tus entregas y los cargos que te corresponden."
    >
      {(datos) => {
        if (!portal.soluciones.mercanciaDanada || !datos.danos || !datos.resumenDeDanos) {
          return (
            <div className="rounded-lg border border-borde bg-superficie">
              <EmptyState
                icono={PackageCheck}
                titulo="El registro de mercancía dañada no está activo"
                descripcion="Cuando la empresa lo active, aquí verás los daños de tus entregas y sus cargos."
              />
            </div>
          );
        }
        const resumen = datos.resumenDeDanos;
        const porPestana = datos.danos;
        return (
          <>
            <KpiRow>
              <KpiCard
                etiqueta="Artículos dañados"
                valor={formatNumero(resumen.piezas)}
                subtexto={`${formatNumero(resumen.registros)} registros`}
              />
              <KpiCard
                etiqueta="Costo de lo dañado"
                valor={formatMoneda(resumen.importe)}
              />
              <KpiCard
                etiqueta="Cargo pendiente"
                valor={formatMoneda(resumen.cargoPendiente)}
                subtexto={`${formatMoneda(resumen.cargoDescontado)} ya descontado`}
                tono={resumen.cargoPendiente > 0 ? "alerta" : "neutro"}
              />
            </KpiRow>
            <div className="flex flex-col gap-3">
              <BarraFiltros>
                <PillsFiltro<PestanaDano>
                  etiqueta="Estatus"
                  valor={pestana}
                  onChange={setPestana}
                  opciones={PESTANAS_DANO.map((valor) => ({
                    valor,
                    etiqueta: ETIQUETA_PESTANA_DANO[valor],
                    conteo: porPestana[valor].length,
                  }))}
                />
              </BarraFiltros>
              <DataTable
                columnas={COLUMNAS}
                datos={porPestana[pestana]}
                idDeFila={(d) => d.id}
                busqueda={{ marcador: "Buscar por folio o producto" }}
                exportar={{ nombreArchivo: "mercancia-danada" }}
                filtrosActivos={pestana !== "TODOS"}
                onLimpiarFiltros={() => setPestana("TODOS")}
                ocultarEnMovil={["fecha", "tipo", "disposicion"]}
                vacio={
                  <EmptyState
                    icono={PackageX}
                    titulo="Sin mercancía dañada"
                    descripcion="Ninguna de tus entregas tiene daños registrados."
                  />
                }
              />
            </div>
          </>
        );
      }}
    </MarcoDelPortal>
  );
}
