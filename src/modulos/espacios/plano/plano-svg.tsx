"use client";

import type { KeyboardEvent } from "react";

import { StatusChip, type TonoChip } from "@/components/shared";
import { cn } from "@/lib/utils";

import {
  ESTADOS_DE_OFICINA,
  ETIQUETA_ESTADO_DE_OFICINA,
  TONO_ESTADO_DE_OFICINA,
} from "../dominio/oficinas";
import {
  ETIQUETA_ESTADO_DE_SALA,
  TONO_ESTADO_DE_SALA,
  type EstadoDeSala,
  type LugarDelPlano,
  type PlanoDelPiso,
} from "./agregados";

/** Relleno sutil y borde del tono del estado (el mismo lenguaje del plano de locales). */
const TRAZO_TONO: Record<TonoChip, string> = {
  verde: "fill-exito-sutil stroke-exito",
  ambar: "fill-atencion-sutil stroke-atencion",
  rojo: "fill-peligro-sutil stroke-peligro",
  azul: "fill-informacion-sutil stroke-informacion",
  morado: "fill-nuevo-sutil stroke-nuevo",
  neutro: "fill-neutro-sutil stroke-neutro",
};

const ESTADOS_DE_SALA: readonly EstadoDeSala[] = ["LIBRE_AHORA", "OCUPADA_AHORA"];

/** Tono y texto del estado de un lugar dibujado. */
export function estadoDelLugar(lugar: LugarDelPlano): {
  tono: TonoChip;
  etiqueta: string;
} {
  return lugar.tipo === "SALA"
    ? {
        tono: TONO_ESTADO_DE_SALA[lugar.estado],
        etiqueta: ETIQUETA_ESTADO_DE_SALA[lugar.estado],
      }
    : {
        tono: TONO_ESTADO_DE_OFICINA[lugar.estado],
        etiqueta: ETIQUETA_ESTADO_DE_OFICINA[lugar.estado],
      };
}

/** Leyenda de los estados del plano: oficinas y salas. */
export function LeyendaDelPlano() {
  return (
    <ul
      aria-label="Leyenda del plano"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      {ESTADOS_DE_OFICINA.map((estado) => (
        <li key={estado}>
          <StatusChip
            tono={TONO_ESTADO_DE_OFICINA[estado]}
            etiqueta={ETIQUETA_ESTADO_DE_OFICINA[estado]}
          />
        </li>
      ))}
      {ESTADOS_DE_SALA.map((estado) => (
        <li key={estado}>
          <StatusChip
            tono={TONO_ESTADO_DE_SALA[estado]}
            etiqueta={ETIQUETA_ESTADO_DE_SALA[estado]}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Plano de un piso en SVG (decisión 8): un rectángulo por espacio en su lugar,
 * con el relleno y el borde del tono de su estado. Cada espacio es un botón
 * accesible con teclado (Tab, Enter o Espacio); el elegido se resalta con el
 * color de marca. El SVG se escala al ancho disponible.
 */
export function PlanoSvg({
  plano,
  nombrePiso,
  seleccionadoId,
  onSeleccionar,
}: {
  plano: PlanoDelPiso;
  nombrePiso: string;
  seleccionadoId: string | null;
  onSeleccionar: (espacioId: string) => void;
}) {
  function alTeclear(evento: KeyboardEvent<SVGGElement>, espacioId: string) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      onSeleccionar(espacioId);
    }
  }

  return (
    <svg
      viewBox={`0 0 ${plano.ancho} ${plano.alto}`}
      role="group"
      aria-label={`Plano de ${nombrePiso}`}
      className="h-auto w-full rounded-md bg-superficie-hundida"
    >
      {plano.lugares.map((lugarDelPlano) => {
        const { lugar, espacio } = lugarDelPlano;
        const { x, y, w, h } = lugar;
        const { tono, etiqueta } = estadoDelLugar(lugarDelPlano);
        const detalle = lugarDelPlano.tipo === "SALA" ? lugarDelPlano.franjas : etiqueta;
        const elegido = espacio.id === seleccionadoId;
        return (
          <g
            key={espacio.id}
            role="button"
            tabIndex={0}
            aria-pressed={elegido}
            aria-label={`${espacio.nombre}: ${etiqueta}${lugarDelPlano.tipo === "SALA" ? `, ${lugarDelPlano.franjas}` : ""}`}
            onClick={() => onSeleccionar(espacio.id)}
            onKeyDown={(evento) => alTeclear(evento, espacio.id)}
            className="group cursor-pointer outline-none"
          >
            <title>{`${espacio.nombre} · ${detalle}`}</title>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={6}
              className={cn(
                "stroke-2 transition-opacity duration-150 ease-salida group-hover:opacity-80 group-focus-visible:stroke-marca",
                TRAZO_TONO[tono],
                elegido && "stroke-marca stroke-4",
              )}
            />
            <foreignObject
              x={x + 8}
              y={y + 8}
              width={w - 16}
              height={h - 16}
              className="pointer-events-none"
            >
              <div className="flex h-full flex-col justify-center gap-1 overflow-hidden text-center select-none">
                <span className="truncate text-base font-semibold text-texto">
                  {espacio.nombre}
                </span>
                <span className="line-clamp-3 text-sm text-texto-secundario">
                  {detalle}
                </span>
              </div>
            </foreignObject>
          </g>
        );
      })}
    </svg>
  );
}
