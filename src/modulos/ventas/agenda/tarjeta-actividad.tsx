"use client";

import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";

import { StatusChip } from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import {
  ETIQUETA_CATEGORIA_AGENDA,
  ETIQUETA_PRIORIDAD,
  TONO_PRIORIDAD,
  type ActividadDeAgenda,
  type PrioridadDeAgenda,
} from "../dominio/agenda";

const FRANJA: Record<PrioridadDeAgenda, string> = {
  ALTA: "border-l-peligro",
  MEDIA: "border-l-atencion",
  BAJA: "border-l-informacion",
};

/** Una actividad del día con su franja de prioridad, su «Por qué» y sus acciones. */
export function TarjetaActividad({
  actividad,
  hecha,
  enlace,
  puedeCompletar,
  completando,
  onCompletar,
}: {
  actividad: ActividadDeAgenda;
  hecha: boolean;
  /** Adónde lleva «Abrir»; sin él, el botón no se muestra. */
  enlace: string | undefined;
  puedeCompletar: boolean;
  completando: boolean;
  onCompletar: () => void;
}) {
  return (
    <article
      className={cn(
        "space-y-2 rounded-lg border border-l-4 border-borde bg-superficie p-3",
        FRANJA[actividad.prioridad],
        hecha && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusChip
          tono={TONO_PRIORIDAD[actividad.prioridad]}
          etiqueta={ETIQUETA_PRIORIDAD[actividad.prioridad]}
        />
        <span className="text-xs text-texto-secundario">
          {ETIQUETA_CATEGORIA_AGENDA[actividad.categoria]}
        </span>
        {hecha ? <StatusChip tono="verde" etiqueta="Hecha" /> : null}
      </div>
      <p className={cn("font-medium text-texto", hecha && "line-through")}>
        {actividad.titulo}
      </p>
      <p className="text-xs text-texto-secundario">{actividad.detalle}</p>
      <p className="text-xs text-texto">
        <span className="font-medium">Por qué: </span>
        {actividad.porQue}
      </p>
      {enlace || (puedeCompletar && !hecha) ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {enlace ? (
            <Link
              href={enlace}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowUpRight aria-hidden />
              Abrir
            </Link>
          ) : null}
          {puedeCompletar && !hecha ? (
            <Button size="sm" disabled={completando} onClick={onCompletar}>
              <Check aria-hidden />
              Marcar como hecha
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
