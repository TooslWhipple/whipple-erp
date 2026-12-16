"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ShieldCheck } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  SegmentedControl,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { MODULOS } from "@/modulos/registro";
import {
  nombreTipoAutorizacion,
  pasoActual,
  repoAutorizaciones,
  type Autorizacion,
} from "@/nucleo/autorizaciones";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_AUTORIZACION,
  TONO_ESTADO_AUTORIZACION,
  VISTAS,
  filasDeVista,
  type VistaAutorizaciones,
} from "./agregados";
import { DetalleAutorizacion } from "./detalle-autorizacion";

/**
 * Autorizaciones: tres vistas (por resolver, mis solicitudes y resueltas) y el
 * detalle de cada una. `idInicial` abre una autorización directamente (`?id=`).
 */
export function PantallaAutorizaciones({ idInicial }: { idInicial?: string }) {
  const { usuario, rol, sucursalActivaId } = useSesion();
  const autorizaciones = useLista(repoAutorizaciones);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const clienteConsultas = useQueryClient();
  const [vista, setVista] = useState<VistaAutorizaciones>("POR_RESOLVER");
  const [abiertaId, setAbiertaId] = useState<string | undefined>(idInicial);

  const usuarioId = usuario?.id ?? "";
  const filas = useMemo(
    () => filasDeVista(autorizaciones.datos, vista, usuarioId, rol),
    [autorizaciones.datos, vista, usuarioId, rol],
  );
  const abierta = autorizaciones.datos.find((a) => a.id === abiertaId);
  const cargando = autorizaciones.cargando || usuarios.cargando || sucursales.cargando;
  const error = autorizaciones.error ?? usuarios.error ?? sucursales.error;

  const nombreDe = (id: string) => usuarios.datos.find((u) => u.id === id)?.nombre ?? id;

  const columnas: ColumnDef<Autorizacion>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (a) => a.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (a) => nombreTipoAutorizacion(a.tipo, MODULOS),
      cell: ({ row }) => (
        <span className="text-xs text-texto-secundario">
          {nombreTipoAutorizacion(row.original.tipo, MODULOS)}
        </span>
      ),
    },
    {
      id: "titulo",
      header: "Título",
      accessorFn: (a) => `${a.titulo} ${a.detalle}`,
      cell: ({ row }) => <span className="font-medium">{row.original.titulo}</span>,
      meta: { etiquetaCsv: "Título", valorCsv: (a) => a.titulo, textoLargo: true },
    },
    {
      id: "importe",
      header: "Importe",
      accessorFn: (a) => a.importe ?? 0,
      cell: ({ row }) =>
        row.original.importe === undefined ? (
          <span className="text-texto-terciario">—</span>
        ) : (
          <MoneyAmount valor={row.original.importe} />
        ),
      meta: { alinear: "derecha", valorCsv: (a) => a.importe ?? "" },
    },
    {
      id: "solicitante",
      header: "Solicitante",
      accessorFn: (a) => nombreDe(a.solicitadaPor),
    },
    {
      id: "paso",
      header: "Paso actual",
      accessorFn: (a) => pasoActual(a)?.etiqueta ?? "—",
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (a) => ETIQUETA_ESTADO_AUTORIZACION[a.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_AUTORIZACION[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_AUTORIZACION[row.original.estado]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Autorizaciones"
        conteo={autorizaciones.datos.length}
        descripcion="Las solicitudes que necesitan el visto bueno de alguien más, con quién las pidió, por qué y en qué paso van."
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          {idInicial !== undefined && !cargando && abierta === undefined ? (
            <SectionCard>
              <p role="status" className="px-4 py-3 text-sm text-texto-secundario">
                La autorización solicitada no se encontró en la sucursal activa.
              </p>
            </SectionCard>
          ) : null}

          <div className="flex flex-col gap-3">
            <SegmentedControl<VistaAutorizaciones>
              etiqueta="Vista"
              valor={vista}
              onChange={setVista}
              opciones={VISTAS}
            />
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(a) => a.id}
              filaActivaId={abiertaId}
              onFilaClick={(a) => setAbiertaId(a.id)}
              busqueda={{ marcador: "Buscar por folio, título o solicitante" }}
              exportar={{ nombreArchivo: "autorizaciones" }}
              ocultarEnMovil={["tipo", "solicitante", "paso"]}
              vacio={
                <EmptyState
                  icono={ShieldCheck}
                  titulo={
                    autorizaciones.datos.length === 0
                      ? "Aún no hay autorizaciones"
                      : "Nada en esta vista"
                  }
                  descripcion={
                    autorizaciones.datos.length === 0
                      ? "Llegan desde los módulos: una cotización de renta por debajo del precio mínimo o un sobregiro de mantenimiento piden autorización aquí."
                      : "Cambia de vista para ver las demás."
                  }
                />
              }
            />
          </div>
        </>
      )}

      {abierta ? (
        <DetalleAutorizacion
          autorizacion={abierta}
          usuario={usuario}
          rol={rol}
          usuarios={usuarios.datos}
          sucursales={sucursales.datos}
          sucursalActivaId={sucursalActivaId}
          onCerrar={() => setAbiertaId(undefined)}
        />
      ) : null}
    </>
  );
}
