import type { ReactNode } from "react";

import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import { FONDO_TONO, type TonoChip } from "./status-chip";

export interface EventoTimeline {
  id: string;
  titulo: string;
  detalle?: string;
  fecha?: FechaISO;
  tono?: TonoChip;
  /** Lo que va bajo el detalle: enlaces, evidencia o acciones del evento. */
  contenido?: ReactNode;
}

/** Historia de un registro, del más antiguo al más reciente, con un punto por evento. */
export function Timeline({ eventos }: { eventos: readonly EventoTimeline[] }) {
  return (
    <ol className="relative space-y-4">
      {eventos.map((evento, i) => (
        <li key={evento.id} className="relative grid grid-cols-[16px_1fr] gap-x-3">
          {i < eventos.length - 1 ? (
            <span
              aria-hidden
              className="absolute top-4 bottom-[-16px] left-[7px] w-px bg-borde"
            />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "relative mt-1 size-2 justify-self-center rounded-full ring-4 ring-superficie",
              FONDO_TONO[evento.tono ?? "neutro"],
            )}
          />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-sm font-medium text-texto">{evento.titulo}</p>
              {evento.fecha ? (
                <time
                  dateTime={evento.fecha}
                  className="text-xs text-texto-terciario tabular-nums"
                >
                  {formatFecha(evento.fecha)}
                </time>
              ) : null}
            </div>
            {evento.detalle ? (
              <p className="text-sm text-texto-secundario">{evento.detalle}</p>
            ) : null}
            {evento.contenido ? <div className="pt-2">{evento.contenido}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
