"use client";

import { useQueryClient } from "@tanstack/react-query";
import { BellRing, TriangleAlert } from "lucide-react";

import { EmptyState, EstadoError, SectionCard } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { MODULOS } from "@/modulos/registro";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { ahora } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import { repoMensajes } from "@/nucleo/mensajeria";

import { notificacionesPorModulo } from "./notificaciones";

/**
 * «Notificaciones automáticas» (decisión 13 del sub-plan 17): lo que el
 * sistema ya envía en la sucursal activa, una fila por módulo de origen.
 */
export function PanelNotificaciones() {
  const clienteConsultas = useQueryClient();
  const mensajes = useLista(repoMensajes);
  const filas = notificacionesPorModulo(mensajes.datos, MODULOS, ahora());

  return (
    <SectionCard titulo="Notificaciones automáticas" sinPadding>
      {mensajes.error ? (
        <EstadoError
          error={mensajes.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : mensajes.cargando ? (
        <div className="p-4">
          <Skeleton className="h-24 w-full" />
        </div>
      ) : filas.length === 0 ? (
        <EmptyState
          icono={BellRing}
          titulo="Sin notificaciones automáticas"
          descripcion="Los avisos que el sistema envía solo (pagos, pedidos, reportes programados) aparecen aquí."
        />
      ) : (
        <ul className="divide-y divide-borde">
          {filas.map((fila) => (
            <li key={fila.modulo} className="flex flex-col gap-0.5 px-4 py-3">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-sm font-medium text-texto">{fila.nombre}</span>
                <span className="text-xs text-texto-secundario tabular-nums">
                  {formatCantidad(fila.cuantos, "mensaje", "mensajes")} ·{" "}
                  {fila.antiguedad}
                </span>
              </span>
              <span className="text-sm break-words text-texto-secundario">
                {fila.resumen}
              </span>
              {fila.fallo ? (
                <span className="flex items-center gap-1 text-xs text-atencion">
                  <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
                  El último no se pudo enviar.
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
