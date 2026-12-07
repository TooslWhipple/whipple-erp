"use client";

import type { ReactNode } from "react";

import { StatusChip } from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatNumero } from "@/nucleo/formato";

import { ETIQUETA_SEMAFORO, TONO_SEMAFORO } from "../control/agregados";
import type { Semaforo } from "../dominio/tipos";

const TODOS = "__todos__";

/** Selector compacto para filtrar una lista; `undefined` es "todos". */
export function SelectFiltro({
  etiqueta,
  todos,
  opciones,
  valor,
  onChange,
  ancho = "w-52",
}: {
  etiqueta: string;
  todos: string;
  opciones: readonly { valor: string; etiqueta: string }[];
  valor: string | undefined;
  onChange: (valor: string | undefined) => void;
  ancho?: string;
}) {
  const items = Object.fromEntries([
    [TODOS, todos],
    ...opciones.map((opcion) => [opcion.valor, opcion.etiqueta]),
  ]);
  return (
    <Select
      items={items}
      value={valor ?? TODOS}
      onValueChange={(nuevo) =>
        onChange(nuevo === null || nuevo === TODOS ? undefined : String(nuevo))
      }
    >
      <SelectTrigger size="sm" aria-label={etiqueta} className={ancho}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={TODOS}>{todos}</SelectItem>
        {opciones.map((opcion) => (
          <SelectItem key={opcion.valor} value={opcion.valor}>
            {opcion.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Semáforo de una obra como estado con punto y texto. */
export function ChipSemaforo({ semaforo }: { semaforo: Semaforo }) {
  return (
    <StatusChip tono={TONO_SEMAFORO[semaforo]} etiqueta={ETIQUETA_SEMAFORO[semaforo]} />
  );
}

/** Índice (SPI o CPI) con dos decimales, o una raya si no hay dato. */
export function Indice({ valor }: { valor: number | null }) {
  return valor === null ? (
    <span className="text-texto-terciario">—</span>
  ) : (
    <span className="tabular-nums">{formatNumero(valor)}</span>
  );
}

/** Renglón etiqueta–valor de un panel o una tarjeta. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}
