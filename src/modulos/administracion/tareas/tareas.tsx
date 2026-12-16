"use client";

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarClock, Play } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import {
  ejecutarTarea,
  reunirTareas,
  repoEjecuciones,
  type TareaProgramada,
} from "@/nucleo/programador";
import { MODULOS } from "@/modulos/registro";

import { NUNCA, filasDeTareas, type FilaTarea } from "./agregados";

const NOMBRE_MODULO = new Map(MODULOS.map((modulo) => [modulo.id, modulo.nombre]));

/** Pantalla Tareas programadas: lo que corre solo cada día, su última ejecución y «Ejecutar ahora». */
export function PantallaTareas() {
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  const clienteConsultas = useQueryClient();
  const tareas = useConsulta<TareaProgramada[]>(
    ["administracion", "tareas", modulosActivos, solucionesActivas],
    () => reunirTareas(MODULOS, modulosActivos, solucionesActivas),
  );
  const ejecuciones = useLista(repoEjecuciones);

  const ejecutar = useMutacion({
    ejecutar: (tarea: TareaProgramada) => ejecutarTarea(tarea, false),
    exito: (ejecucion) => `Tarea ejecutada: ${ejecucion.resumen}`,
  });

  const filas = useMemo(
    () => filasDeTareas(tareas.datos ?? [], ejecuciones.datos),
    [tareas.datos, ejecuciones.datos],
  );

  const columnas: ColumnDef<FilaTarea>[] = [
    {
      id: "tarea",
      header: "Tarea",
      accessorFn: (fila) => fila.tarea.etiqueta,
    },
    {
      id: "modulo",
      header: "Módulo",
      accessorFn: (fila) => NOMBRE_MODULO.get(fila.tarea.modulo) ?? fila.tarea.modulo,
    },
    {
      id: "ultima",
      header: "Última ejecución",
      accessorFn: (fila) => (fila.ultima ? formatFecha(fila.cuando) : NUNCA),
    },
    {
      id: "origen",
      header: "Origen",
      accessorFn: (fila) =>
        fila.ultima ? (fila.ultima.automatica ? "Automática" : "Manual") : NUNCA,
      cell: ({ row }) => {
        const ultima = row.original.ultima;
        return (
          <StatusChip
            tono={!ultima ? "neutro" : ultima.automatica ? "azul" : "morado"}
            etiqueta={!ultima ? NUNCA : ultima.automatica ? "Automática" : "Manual"}
          />
        );
      },
    },
    {
      id: "resumen",
      header: "Resumen",
      accessorFn: (fila) => fila.ultima?.resumen ?? "",
      meta: { textoLargo: true },
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <SoloConPermiso permiso="administracion.tareas.ejecutar">
          <Button
            variant="outline"
            size="sm"
            disabled={ejecutar.pendiente}
            onClick={() => void ejecutar.ejecutar(row.original.tarea)}
          >
            <Play aria-hidden />
            Ejecutar ahora
          </Button>
        </SoloConPermiso>
      ),
    },
  ];

  const error = tareas.error ?? ejecuciones.error;

  return (
    <>
      <PageHeader
        titulo="Tareas programadas"
        conteo={filas.length}
        descripcion="Lo que la aplicación hace sola, una vez al día y en cada sucursal activa, al abrirse."
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={tareas.cargando || ejecuciones.cargando}
          idDeFila={(fila) => fila.tarea.clave}
          vacio={
            <EmptyState
              icono={CalendarClock}
              titulo="No hay tareas programadas"
              descripcion="Las soluciones que se prendan en el Catálogo registrarán aquí sus tareas automáticas: recordatorios, órdenes preventivas y reportes."
            />
          }
        />
      )}
    </>
  );
}
