"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarClock, Pencil, Plus } from "lucide-react";

import {
  DataTable,
  EmptyState,
  MoneyAmount,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { FONDO_TONO } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { anioDe, hoy as hoyReal } from "@/nucleo/fechas";
import { ejecutarTarea } from "@/nucleo/programador";
import { cn } from "@/lib/utils";

import { repoCentros, repoOrdenes, repoPlanes } from "../datos/repositorios";
import {
  ETIQUETA_CATEGORIA,
  ETIQUETA_ESTADO_ORDEN,
  TONO_ESTADO_ORDEN,
} from "../dominio/ordenes";
import { ETIQUETA_MES_CORTO, MESES } from "../dominio/preventivo";
import type { PlanPreventivo } from "../dominio/tipos";
import { tareaGenerarPreventivos } from "../tareas";
import {
  costoDelPrograma,
  matrizDelPrograma,
  type FilaPrograma,
} from "./agregados-programa";
import { DialogoPlan } from "./dialogo-plan";

/** Celda de un mes: vacía si no toca; un punto del estado de su orden o un aro si aún no la tiene. */
function CeldaMes({ mes }: { mes: FilaPrograma["meses"][number] }) {
  if (!mes.toca) return <span className="sr-only">No toca</span>;
  if (!mes.estado) {
    return (
      <span
        title="Toca este mes; aún sin orden"
        className="inline-block size-2.5 rounded-full border border-borde-fuerte"
      />
    );
  }
  return (
    <span
      title={ETIQUETA_ESTADO_ORDEN[mes.estado]}
      className={cn(
        "inline-block size-2.5 rounded-full",
        FONDO_TONO[TONO_ESTADO_ORDEN[mes.estado]],
      )}
    />
  );
}

/**
 * Pestaña Programa preventivo de Órdenes: la matriz de planes por mes del año,
 * alta y edición de planes, y «Generar órdenes del mes», que corre la tarea
 * programada en todas las sucursales y deja la corrida en Tareas programadas.
 */
export function ProgramaPreventivo() {
  const planes = useLista(repoPlanes);
  const centros = useLista(repoCentros);
  const ordenes = useLista(repoOrdenes);
  const [editando, setEditando] = useState<PlanPreventivo | undefined>(undefined);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const hoy = hoyReal();
  const anio = anioDe(hoy);
  const cargando = planes.cargando || centros.cargando || ordenes.cargando;

  const filas = useMemo(
    () =>
      cargando
        ? []
        : matrizDelPrograma(planes.datos, centros.datos, ordenes.datos, anio, hoy),
    [cargando, planes.datos, centros.datos, ordenes.datos, anio, hoy],
  );

  const generar = useMutacion({
    ejecutar: () => ejecutarTarea(tareaGenerarPreventivos, false),
    exito: (ejecucion) => `Órdenes del mes: ${ejecucion.resumen}.`,
  });

  function abrir(plan?: PlanPreventivo) {
    setEditando(plan);
    setDialogoAbierto(true);
  }

  const columnas: ColumnDef<FilaPrograma>[] = [
    {
      id: "plan",
      header: "Plan",
      accessorFn: (f) => `${f.plan.titulo} ${f.centro.nombre}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">
            {row.original.plan.titulo}
          </span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.centro.nombre} ·{" "}
            {ETIQUETA_CATEGORIA[row.original.plan.categoria]}
          </span>
        </span>
      ),
      meta: { etiquetaCsv: "Plan", valorCsv: (f) => f.plan.titulo },
    },
    ...MESES.map((mes): ColumnDef<FilaPrograma> => ({
      id: `mes-${mes}`,
      header: ETIQUETA_MES_CORTO[mes - 1],
      accessorFn: (f) => (f.meses[mes - 1].toca ? "Sí" : ""),
      cell: ({ row }) => <CeldaMes mes={row.original.meses[mes - 1]} />,
      enableSorting: false,
    })),
    {
      id: "costo",
      header: "Costo por mes",
      accessorFn: (f) => f.plan.costoEstimado,
      cell: ({ row }) => <MoneyAmount valor={row.original.plan.costoEstimado} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => (f.plan.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.plan.activo ? "verde" : "neutro"}
          etiqueta={row.original.plan.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
    {
      id: "acciones",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <SoloConPermiso permiso="mantenimiento.ordenes.crear">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Editar ${row.original.plan.titulo}`}
            onClick={() => abrir(row.original.plan)}
          >
            <Pencil />
          </Button>
        </SoloConPermiso>
      ),
    },
  ];

  return (
    <SectionCard
      titulo={`Programa preventivo ${anio}`}
      extra={
        <SoloConPermiso permiso="mantenimiento.ordenes.crear">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={generar.pendiente}
              onClick={() => void generar.ejecutar(undefined)}
            >
              <CalendarClock /> Generar órdenes del mes
            </Button>
            <Button size="sm" onClick={() => abrir()}>
              <Plus /> Nuevo plan
            </Button>
          </div>
        </SoloConPermiso>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-texto-secundario">
          Costo estimado del programa en {anio}:{" "}
          <MoneyAmount
            valor={costoDelPrograma(filas)}
            className="font-medium text-texto"
          />
          . Un punto de color es la orden del mes con su estado; un aro, un mes que toca y
          aún no tiene orden.
        </p>
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={cargando}
          idDeFila={(f) => f.plan.id}
          busqueda={{ marcador: "Buscar plan o centro" }}
          exportar={{ nombreArchivo: `programa-preventivo-${anio}` }}
          vacio={
            <EmptyState
              icono={CalendarClock}
              titulo="Todavía no hay planes preventivos"
              descripcion="Un plan dice en qué meses toca una actividad y con qué recurso; cada mes se genera su orden."
            />
          }
        />
      </div>
      <DialogoPlan
        abierto={dialogoAbierto}
        onAbiertoChange={setDialogoAbierto}
        plan={editando}
      />
    </SectionCard>
  );
}
