"use client";

import type { KeyboardEvent } from "react";

import { StatusChip, type TonoChip } from "@/components/shared";
import { cn } from "@/lib/utils";

import { LIENZO } from "../datos/planos";
import {
  CATEGORIAS_LOCAL,
  ETIQUETA_CATEGORIA,
  TONO_CATEGORIA,
} from "../dominio/ocupacion";
import type { PlantaConLocales } from "./agregados";

/** Relleno sutil y borde del tono de cada categoría. */
const TRAZO_TONO: Record<TonoChip, string> = {
  verde: "fill-exito-sutil stroke-exito",
  ambar: "fill-atencion-sutil stroke-atencion",
  rojo: "fill-peligro-sutil stroke-peligro",
  azul: "fill-informacion-sutil stroke-informacion",
  morado: "fill-nuevo-sutil stroke-nuevo",
  neutro: "fill-neutro-sutil stroke-neutro",
};

/** Leyenda de las categorías del plano. */
export function LeyendaPlano() {
  return (
    <ul
      aria-label="Leyenda del plano"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      {CATEGORIAS_LOCAL.map((categoria) => (
        <li key={categoria}>
          <StatusChip
            tono={TONO_CATEGORIA[categoria]}
            etiqueta={ETIQUETA_CATEGORIA[categoria]}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Plano de una planta en SVG: un rectángulo por local, coloreado por su
 * categoría. Cada local es un botón accesible con teclado (Tab, Enter o
 * Espacio); el elegido se resalta con el color de marca.
 */
export function PlanoLocales({
  planta,
  seleccionadoId,
  onSeleccionar,
}: {
  planta: PlantaConLocales;
  seleccionadoId: string | null;
  onSeleccionar: (localId: string) => void;
}) {
  function alTeclear(evento: KeyboardEvent<SVGGElement>, localId: string) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      onSeleccionar(localId);
    }
  }

  return (
    <svg
      viewBox={`0 0 ${LIENZO.ancho} ${planta.alto}`}
      role="group"
      aria-label={`Plano de ${planta.planta.nombre}`}
      className="h-auto w-full rounded-md bg-superficie-hundida"
    >
      {planta.locales.map(({ local, categoria }) => {
        const { x, y, w, h } = local.geometria;
        const elegido = local.id === seleccionadoId;
        return (
          <g
            key={local.id}
            role="button"
            tabIndex={0}
            aria-pressed={elegido}
            aria-label={`Local ${local.codigo}: ${ETIQUETA_CATEGORIA[categoria]}${local.nombreComercial ? `, ${local.nombreComercial}` : ""}`}
            onClick={() => onSeleccionar(local.id)}
            onKeyDown={(evento) => alTeclear(evento, local.id)}
            className="group cursor-pointer outline-none"
          >
            <title>{`${local.codigo} · ${ETIQUETA_CATEGORIA[categoria]}`}</title>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={4}
              className={cn(
                "stroke-2 transition-opacity duration-150 ease-salida group-hover:opacity-80 group-focus-visible:stroke-marca",
                TRAZO_TONO[TONO_CATEGORIA[categoria]],
                elegido && "stroke-marca stroke-4",
              )}
            />
            <text
              x={x + w / 2}
              y={y + h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              className="pointer-events-none fill-texto text-sm font-medium select-none"
            >
              {local.codigo}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
