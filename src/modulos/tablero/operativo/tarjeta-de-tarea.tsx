import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { StatusChip } from "@/components/shared";
import { FONDO_TONO } from "@/components/shared/status-chip";
import { ETIQUETA_SEVERIDAD, TONO_SEVERIDAD } from "@/modulos/bandeja";
import { cn } from "@/lib/utils";

import type { TareaDelTablero } from "./agregados";

/**
 * Tarjeta de una tarea del tablero operativo: franja del tono de su
 * severidad, título, «Regla · referencia», su vencimiento y una flecha que
 * abre la pantalla de la alerta (la bandeja ya dejó solo las de ruta accesible).
 */
export function TarjetaDeTarea({ tarea }: { tarea: TareaDelTablero }) {
  const { alerta } = tarea;
  const tono = TONO_SEVERIDAD[alerta.severidad];
  return (
    <li>
      <Link
        href={alerta.ruta}
        aria-label={`${alerta.titulo}: ${tarea.etiqueta}. Abrir`}
        className="flex items-stretch gap-3 rounded-md border border-borde bg-superficie transition-colors duration-150 ease-salida hover:bg-superficie-hundida"
      >
        <span aria-hidden className={cn("w-1 shrink-0 rounded-l-md", FONDO_TONO[tono])} />
        <span className="flex min-w-0 flex-1 flex-col gap-1 py-2.5">
          <span className="truncate text-sm font-medium text-texto">{alerta.titulo}</span>
          <span className="text-xs break-words text-texto-secundario">
            {alerta.etiquetaRegla} · {alerta.detalle}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip tono={tono} etiqueta={ETIQUETA_SEVERIDAD[alerta.severidad]} />
            <span
              className={cn(
                "text-xs tabular-nums",
                tarea.dias > 0 ? "text-peligro" : "text-texto-secundario",
              )}
            >
              {tarea.etiqueta}
            </span>
          </span>
        </span>
        <span className="flex items-center pr-3 text-texto-terciario">
          <ArrowRight aria-hidden className="size-4" />
        </span>
      </Link>
    </li>
  );
}
