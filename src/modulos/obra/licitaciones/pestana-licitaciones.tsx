"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Gavel, Plus } from "lucide-react";

import {
  DataTable,
  EmptyState,
  MoneyAmount,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_PARTIDA } from "@/modulos/catalogos";
import { formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import type { ContextoExpediente } from "../expediente/contexto";
import { ESTADO_LICITACION, filasLicitaciones, type FilaLicitacion } from "./agregados";
import { DetalleLicitacion } from "./detalle-licitacion";
import { DialogoLicitacion } from "./dialogo-licitacion";

/** Licitaciones del proyecto: lista, alta y el detalle de cada una. */
export function PestanaLicitaciones({
  proyecto,
  licitaciones,
  proveedores,
  usuarios,
  hoy,
  abrirContrato,
}: ContextoExpediente) {
  const puedeGestionar = usePermiso("obra.licitaciones.gestionar");
  const [abiertaId, setAbiertaId] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const filas = useMemo(
    () => filasLicitaciones(licitaciones, proveedores),
    [licitaciones, proveedores],
  );
  const abierta = licitaciones.find((l) => l.id === abiertaId);

  const nueva = (
    <Button onClick={() => setCreando(true)}>
      <Plus aria-hidden />
      Nueva licitación
    </Button>
  );

  const columnas: ColumnDef<FilaLicitacion>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (f) => f.licitacion.folio,
      cell: ({ getValue }) => (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ),
    },
    {
      id: "partida",
      header: "Partida",
      accessorFn: (f) => ETIQUETA_PARTIDA[f.licitacion.partida],
    },
    {
      id: "base",
      header: "Presupuesto base",
      accessorFn: (f) => f.licitacion.presupuestoBase,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "invitados",
      header: "Invitados",
      accessorFn: (f) => f.respuesta.invitados,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.respuesta.invitados)}
          <span className="text-texto-secundario">
            {" · "}
            {formatNumero(row.original.respuesta.respondieron)} respondieron
          </span>
        </span>
      ),
    },
    {
      id: "rondas",
      header: "Rondas",
      accessorFn: (f) => f.rondas,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "mejor",
      header: "Mejor propuesta",
      accessorFn: (f) => f.mejor?.monto ?? 0,
      cell: ({ row }) =>
        row.original.mejor ? (
          <span className="flex flex-col items-end">
            <MoneyAmount valor={row.original.mejor.monto} />
            <span className="max-w-48 truncate text-xs text-texto-secundario">
              {row.original.ganador ?? row.original.mejor.proveedor}
            </span>
          </span>
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ESTADO_LICITACION[f.licitacion.estado].etiqueta,
      cell: ({ row }) => (
        <StatusChip
          tono={ESTADO_LICITACION[row.original.licitacion.estado].tono}
          etiqueta={ESTADO_LICITACION[row.original.licitacion.estado].etiqueta}
        />
      ),
    },
  ];

  return (
    <>
      {abierta ? (
        <DetalleLicitacion
          licitacion={abierta}
          proveedores={proveedores}
          usuarios={usuarios}
          hoy={hoy}
          onVolver={() => setAbiertaId(null)}
          onAdjudicada={(contrato) => {
            if (contrato) abrirContrato(contrato.id);
          }}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex justify-end">
            <SoloConPermiso permiso="obra.licitaciones.gestionar">{nueva}</SoloConPermiso>
          </div>
          <DataTable
            columnas={columnas}
            datos={filas}
            idDeFila={(f) => f.licitacion.id}
            busqueda={{ marcador: "Buscar por folio o partida" }}
            exportar={{ nombreArchivo: "licitaciones" }}
            onFilaClick={(f) => setAbiertaId(f.licitacion.id)}
            ocultarEnMovil={["base", "rondas"]}
            vacio={
              <EmptyState
                icono={Gavel}
                titulo="Todavía no hay licitaciones"
                descripcion="Licita una partida entre contratistas para elegir al de mejor propuesta."
                accion={puedeGestionar ? nueva : undefined}
              />
            }
          />
        </div>
      )}
      <DialogoLicitacion
        abierto={creando}
        onAbiertoChange={setCreando}
        proyectoId={proyecto.id}
        proveedores={proveedores}
        onCreada={(licitacion) => setAbiertaId(licitacion.id)}
      />
    </>
  );
}
