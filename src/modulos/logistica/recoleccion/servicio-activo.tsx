"use client";

import { History, Truck } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  SectionCard,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";

import type { TableroDeRecoleccion } from "./datos/lectura";
import { etiquetaDeRuta } from "./datos/rutas";
import type { ServicioDeRecoleccion } from "./dominio/tipos";
import {
  ETIQUETA_ESTADO_SERVICIO,
  TONO_ESTADO_SERVICIO,
  avanceDelServicio,
} from "./dominio/trazabilidad";

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-texto-secundario">{etiqueta}</dt>
      <dd className="truncate text-sm font-medium text-texto tabular-nums">{valor}</dd>
    </div>
  );
}

/**
 * El servicio que viene en camino o ya asignado y, junto a él, la línea de
 * tiempo del último servicio con hitos (captura p32-1). Un clic en la tarjeta
 * abre su detalle.
 */
export function ServicioActivo({
  tablero,
  onAbrir,
}: {
  tablero: TableroDeRecoleccion;
  onAbrir: (servicio: ServicioDeRecoleccion) => void;
}) {
  const { activo, ultimo } = tablero;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SectionCard titulo="Servicio activo">
        {activo ? (
          <button
            type="button"
            onClick={() => onAbrir(activo.servicio)}
            className="flex w-full cursor-pointer flex-col gap-3 rounded-md text-left"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-semibold text-texto">
                {activo.servicio.estado === "EN_CAMINO"
                  ? "Servicio en camino…"
                  : "Servicio asignado"}
              </p>
              <StatusChip
                tono={TONO_ESTADO_SERVICIO[activo.servicio.estado]}
                etiqueta={ETIQUETA_ESTADO_SERVICIO[activo.servicio.estado]}
              />
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Dato etiqueta="Folio" valor={activo.servicio.folio} />
              <Dato
                etiqueta="Ruta"
                valor={activo.ruta ? etiquetaDeRuta(activo.ruta) : "Sin ruta registrada"}
              />
              <Dato
                etiqueta="Llegada estimada"
                valor={
                  activo.ruta && activo.llegada
                    ? `${formatFecha(activo.ruta.fecha)} · ${activo.llegada.hora}`
                    : "Sin estimar"
                }
              />
            </dl>
            <BarraProgreso
              valor={avanceDelServicio(activo.servicio.estado)}
              etiqueta={`Avance de ${activo.servicio.folio}`}
            />
          </button>
        ) : (
          <EmptyState
            icono={Truck}
            titulo="Sin servicio activo"
            descripcion="Los servicios asignados a una ruta o en camino aparecen aquí."
          />
        )}
      </SectionCard>
      <SectionCard titulo="Actividad de tu último servicio">
        {ultimo ? (
          <Timeline eventos={ultimo.eventos} />
        ) : (
          <EmptyState
            icono={History}
            titulo="Sin servicios recolectados"
            descripcion="La trazabilidad aparece al registrar la primera recolección."
          />
        )}
      </SectionCard>
    </div>
  );
}
