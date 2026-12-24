"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Gavel, UserX } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  StatusChip,
} from "@/components/shared";
import { ETIQUETA_PARTIDA } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useConsulta } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useTitularDePortal } from "@/nucleo/sesion/use-titular-de-portal";

import { repoLicitaciones } from "../datos/repositorios";
import { ESTADO_PORTAL, filasPortal, type FilaPortal } from "./agregados";

/**
 * Portal del contratista: las licitaciones donde su proveedor está invitado.
 * La consulta ya trae los datos recortados: nunca llegan propuestas ajenas.
 * Son de todas las sucursales: al contratista lo puede invitar cualquiera.
 */
export function MisLicitaciones() {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const titular = useTitularDePortal("contratista");
  const proveedorId = titular.titularId;
  const consulta = useConsulta(
    [repoLicitaciones.coleccion, "portal", proveedorId ?? ""],
    async () =>
      proveedorId
        ? filasPortal(
            await repoLicitaciones.listarTodas(),
            await repoProyectos.listarTodas(),
            proveedorId,
          )
        : [],
  );
  const filas = consulta.datos ?? [];

  const columnas: ColumnDef<FilaPortal>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (f) => f.folio,
      cell: ({ getValue }) => (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ),
    },
    {
      id: "proyecto",
      header: "Proyecto",
      accessorFn: (f) => f.proyecto,
      cell: ({ getValue }) => (
        <span className="block truncate">{getValue<string>()}</span>
      ),
    },
    { id: "partida", header: "Partida", accessorFn: (f) => ETIQUETA_PARTIDA[f.partida] },
    {
      id: "ronda",
      header: "Ronda",
      accessorFn: (f) => f.ronda ?? 0,
      cell: ({ row }) =>
        row.original.ronda === null ? (
          <span className="text-texto-terciario">—</span>
        ) : (
          <span className="tabular-nums">{formatNumero(row.original.ronda)}</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (f) => f.fecha ?? "",
      cell: ({ getValue }) =>
        getValue<string>() ? (
          <span className="whitespace-nowrap tabular-nums">
            {formatFecha(getValue<string>())}
          </span>
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
    },
    {
      id: "propuesta",
      header: "Tu propuesta",
      accessorFn: (f) => f.montoPropio ?? 0,
      cell: ({ row }) =>
        row.original.montoPropio === undefined ? (
          <span className="text-texto-terciario">—</span>
        ) : (
          <MoneyAmount valor={row.original.montoPropio} />
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ESTADO_PORTAL[f.estado].etiqueta,
      cell: ({ row }) => (
        <StatusChip
          tono={ESTADO_PORTAL[row.original.estado].tono}
          etiqueta={ESTADO_PORTAL[row.original.estado].etiqueta}
        />
      ),
    },
  ];

  const encabezado = (
    <PageHeader
      titulo="Mis licitaciones"
      conteo={proveedorId ? filas.length : undefined}
      descripcion="Las licitaciones a las que te invitaron. Responde con tus precios mientras la ronda esté abierta."
    />
  );

  if (titular.sinTitular) {
    return (
      <>
        {encabezado}
        <div className="rounded-lg border border-borde bg-superficie">
          <EmptyState
            icono={UserX}
            titulo="Tu usuario no está ligado a un contratista"
            descripcion="Pide al administrador que ligue tu usuario a tu empresa para ver las licitaciones a las que te invitan."
          />
        </div>
      </>
    );
  }

  return (
    <>
      {encabezado}
      {consulta.error ? (
        <EstadoError
          error={consulta.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={consulta.cargando || titular.cargando}
          idDeFila={(f) => f.id}
          busqueda={{ marcador: "Buscar por folio, proyecto o partida" }}
          onFilaClick={(f) => router.push(`/mis-licitaciones/${f.id}`)}
          ocultarEnMovil={["fecha", "propuesta"]}
          vacio={
            <EmptyState
              icono={Gavel}
              titulo="No tienes licitaciones abiertas"
              descripcion="Cuando control de obra te invite a cotizar una partida, aparecerá aquí."
            />
          }
        />
      )}
    </>
  );
}
