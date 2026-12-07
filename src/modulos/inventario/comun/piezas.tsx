"use client";

import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Valor centinela de "sin filtro" o "sin elección" en los selectores. */
const NINGUNO = "ninguno";

/** Renglón etiqueta–valor de un inspector. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

export function SinDato() {
  return <span className="text-texto-terciario">—</span>;
}

/** Selector de la barra de filtros con la opción "todos" al inicio. */
export function SelectFiltro({
  etiqueta,
  todos,
  opciones,
  valor,
  onChange,
  ancho = "w-56",
}: {
  etiqueta: string;
  todos: string;
  opciones: readonly { valor: string; etiqueta: string }[];
  valor: string | undefined;
  onChange: (valor: string | undefined) => void;
  ancho?: string;
}) {
  const items = Object.fromEntries([
    [NINGUNO, todos],
    ...opciones.map((opcion) => [opcion.valor, opcion.etiqueta]),
  ]);
  return (
    <Select
      items={items}
      value={valor ?? NINGUNO}
      onValueChange={(nuevo) =>
        onChange(nuevo === null || nuevo === NINGUNO ? undefined : String(nuevo))
      }
    >
      <SelectTrigger size="sm" aria-label={etiqueta} className={ancho}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NINGUNO}>{todos}</SelectItem>
        {opciones.map((opcion) => (
          <SelectItem key={opcion.valor} value={opcion.valor}>
            {opcion.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Selector de formulario con una opción vacía ("Sin proyecto"); el vacío es `""`. */
export function SelectOpcional({
  id,
  valor,
  onChange,
  opciones,
  ninguna,
  disabled,
  invalido,
}: {
  id: string;
  valor: string;
  onChange: (valor: string) => void;
  opciones: readonly { valor: string; etiqueta: string }[];
  ninguna: string;
  disabled?: boolean;
  invalido?: boolean;
}) {
  const items = Object.fromEntries([
    [NINGUNO, ninguna],
    ...opciones.map((opcion) => [opcion.valor, opcion.etiqueta]),
  ]);
  return (
    <Select
      items={items}
      value={valor === "" ? NINGUNO : valor}
      disabled={disabled}
      onValueChange={(nuevo) =>
        onChange(nuevo === null || nuevo === NINGUNO ? "" : String(nuevo))
      }
    >
      <SelectTrigger
        id={id}
        className="w-full"
        aria-invalid={invalido ? true : undefined}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NINGUNO}>{ninguna}</SelectItem>
        {opciones.map((opcion) => (
          <SelectItem key={opcion.valor} value={opcion.valor}>
            {opcion.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Rango de fechas compacto para la barra de filtros. */
export function FiltroRangoFechas({
  id,
  desde,
  hasta,
  onChange,
}: {
  id: string;
  desde: string | undefined;
  hasta: string | undefined;
  onChange: (rango: { desde?: string; hasta?: string }) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Label
        htmlFor={`${id}-desde`}
        className="text-xs font-normal text-texto-secundario"
      >
        Desde
      </Label>
      <Input
        id={`${id}-desde`}
        type="date"
        className="h-7 w-36 text-xs max-lg:h-11"
        value={desde ?? ""}
        max={hasta}
        onChange={(evento) =>
          onChange({ desde: evento.target.value || undefined, hasta })
        }
      />
      <Label
        htmlFor={`${id}-hasta`}
        className="text-xs font-normal text-texto-secundario"
      >
        Hasta
      </Label>
      <Input
        id={`${id}-hasta`}
        type="date"
        className="h-7 w-36 text-xs max-lg:h-11"
        value={hasta ?? ""}
        min={desde}
        onChange={(evento) =>
          onChange({ desde, hasta: evento.target.value || undefined })
        }
      />
    </div>
  );
}
