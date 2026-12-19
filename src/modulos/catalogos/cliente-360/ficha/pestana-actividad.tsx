"use client";

import { History } from "lucide-react";

import { EmptyState, Timeline, type EventoTimeline } from "@/components/shared";

/** Contactos, avisos enviados, facturas y pedidos del cliente, de lo más reciente a lo más antiguo. */
export function PestanaActividad({ eventos }: { eventos: readonly EventoTimeline[] }) {
  return eventos.length === 0 ? (
    <EmptyState
      icono={History}
      titulo="Sin actividad registrada"
      descripcion="Registra una llamada o una visita para empezar su historial."
    />
  ) : (
    <div className="rounded-lg border border-borde bg-superficie p-4">
      <Timeline eventos={eventos} />
    </div>
  );
}
