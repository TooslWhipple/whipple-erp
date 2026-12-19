import { FONDO_TONO } from "@/components/shared/status-chip";
import { cn } from "@/lib/utils";

import type { TarjetaDeCierre } from "../dominio/cierre";

/**
 * Una tarjeta «Por qué y qué hacer» del cierre (p25-3): una franja del tono,
 * el título, el porqué y lo que se sugiere hacer. La usan la vista «Por
 * cerrar» y el diálogo de cierre.
 */
export function TarjetaPorQue({ tarjeta }: { tarjeta: TarjetaDeCierre }) {
  return (
    <article className="flex min-w-0 gap-3 rounded-md border border-borde bg-superficie p-3">
      <span
        aria-hidden
        className={cn("w-1 shrink-0 rounded-full", FONDO_TONO[tarjeta.tono])}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-sm font-semibold text-texto">{tarjeta.titulo}</h3>
        <p className="text-sm break-words text-texto">{tarjeta.porQue}</p>
        <p className="text-xs break-words text-texto-secundario">{tarjeta.queHacer}</p>
      </div>
    </article>
  );
}
