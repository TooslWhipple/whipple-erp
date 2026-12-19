"use client";

import { useRef, useState, type KeyboardEvent } from "react";

import { StatusChip, type TonoChip } from "@/components/shared";
import { formatNumero } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import type { Cuadricula } from "./agregados";
import { ESTADOS_LOTE, ETIQUETA_ESTADO_LOTE, TONO_ESTADO_LOTE } from "./dominio/lotes";

/** Relleno sutil y borde del tono de cada estado. */
const CELDA_TONO: Record<TonoChip, string> = {
  verde: "bg-exito-sutil border-exito",
  ambar: "bg-atencion-sutil border-atencion",
  rojo: "bg-peligro-sutil border-peligro",
  azul: "bg-informacion-sutil border-informacion",
  morado: "bg-nuevo-sutil border-nuevo",
  neutro: "bg-neutro-sutil border-neutro",
};

const MOVIMIENTO: Readonly<Record<string, [number, number]>> = {
  ArrowRight: [0, 1],
  ArrowLeft: [0, -1],
  ArrowDown: [1, 0],
  ArrowUp: [-1, 0],
};

/** Leyenda con el conteo de lotes por estado. */
export function LeyendaLotes({ conteo }: { conteo: Cuadricula["conteo"] }) {
  return (
    <ul
      aria-label="Leyenda de la lotificación"
      className="flex flex-wrap gap-x-3 gap-y-2"
    >
      {ESTADOS_LOTE.map((estado) => (
        <li key={estado}>
          <StatusChip
            tono={TONO_ESTADO_LOTE[estado]}
            etiqueta={`${ETIQUETA_ESTADO_LOTE[estado]} · ${formatNumero(conteo[estado])}`}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Cuadrícula de manzanas por lotes (captura `p28-1`), coloreada por estado.
 * Es una rejilla navegable con el teclado: Tab entra, las flechas se mueven
 * entre lotes y Enter o Espacio abren la ficha.
 */
export function Lotificacion({
  cuadricula,
  seleccionadoId,
  onSeleccionar,
}: {
  cuadricula: Cuadricula;
  seleccionadoId: string | undefined;
  onSeleccionar: (loteId: string) => void;
}) {
  const celdas = useRef(new Map<string, HTMLButtonElement>());
  const [activo, setActivo] = useState<[number, number]>([0, 0]);
  const { manzanas, columnas } = cuadricula;

  function mover(
    evento: KeyboardEvent<HTMLButtonElement>,
    fila: number,
    columna: number,
  ) {
    const paso = MOVIMIENTO[evento.key];
    if (!paso) return;
    evento.preventDefault();
    const nuevaFila = Math.min(manzanas.length - 1, Math.max(0, fila + paso[0]));
    const lotes = manzanas[nuevaFila].lotes;
    const nuevaColumna = Math.min(lotes.length - 1, Math.max(0, columna + paso[1]));
    setActivo([nuevaFila, nuevaColumna]);
    celdas.current.get(lotes[nuevaColumna].id)?.focus();
  }

  return (
    <div className="overflow-x-auto">
      <table
        role="grid"
        aria-label="Lotificación por manzana"
        className="border-separate border-spacing-1"
      >
        <thead>
          <tr>
            <th scope="col" className="sr-only">
              Manzana
            </th>
            {Array.from({ length: columnas }, (_, i) => (
              <th
                key={i}
                scope="col"
                className="text-center text-xs font-normal text-texto-secundario"
              >
                L{i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {manzanas.map((manzana, fila) => (
            <tr key={manzana.manzana}>
              <th
                scope="row"
                className="pr-1 text-right text-xs font-normal text-texto-secundario"
              >
                M{manzana.manzana}
              </th>
              {manzana.lotes.map((lote, columna) => {
                const elegido = lote.id === seleccionadoId;
                const esActivo = activo[0] === fila && activo[1] === columna;
                return (
                  <td key={lote.id} className="p-0">
                    <button
                      ref={(nodo) => {
                        if (nodo) celdas.current.set(lote.id, nodo);
                        else celdas.current.delete(lote.id);
                      }}
                      type="button"
                      tabIndex={esActivo ? 0 : -1}
                      aria-label={`Lote ${lote.clave}, ${ETIQUETA_ESTADO_LOTE[lote.estado].toLowerCase()}`}
                      aria-pressed={elegido}
                      onFocus={() => setActivo([fila, columna])}
                      onKeyDown={(evento) => mover(evento, fila, columna)}
                      onClick={() => onSeleccionar(lote.id)}
                      className={cn(
                        "flex h-9 w-14 cursor-pointer items-center justify-center rounded-md border text-xs font-medium text-texto tabular-nums transition-colors duration-150 ease-salida hover:border-texto focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-marca",
                        CELDA_TONO[TONO_ESTADO_LOTE[lote.estado]],
                        elegido && "ring-2 ring-marca",
                      )}
                    >
                      {lote.clave}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
