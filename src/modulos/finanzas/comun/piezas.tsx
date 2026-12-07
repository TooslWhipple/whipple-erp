"use client";

import type { ReactNode } from "react";
import { CalendarRange } from "lucide-react";

import { SelectorBuscable, type OpcionSelector } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { rangoActivo, type RangoFechas } from "./filtros";

/** Renglón etiqueta–valor del inspector. */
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

/** Fila de importe alineada a la derecha; con `fuerte` cierra el bloque con un filete. */
export function RenglonImporte({
  etiqueta,
  children,
  fuerte,
}: {
  etiqueta: string;
  children: ReactNode;
  fuerte?: boolean;
}) {
  return (
    <div
      className={
        fuerte
          ? "flex items-baseline justify-between gap-3 border-t border-borde pt-2 text-sm font-semibold"
          : "flex items-baseline justify-between gap-3 text-sm"
      }
    >
      <span className={fuerte ? "text-texto" : "text-texto-secundario"}>{etiqueta}</span>
      <span className="tabular-nums">{children}</span>
    </div>
  );
}

/** Valor centinela de "sin filtro" en los selectores. */
export const TODOS = "todos";

/** Selector de la barra de filtros con la opción "todos" al inicio. */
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

/** Selector con búsqueda para filtrar por cliente o proveedor. */
export function FiltroTercero({
  id,
  todos,
  opciones,
  valor,
  onChange,
}: {
  id: string;
  todos: string;
  opciones: readonly OpcionSelector[];
  valor: string | undefined;
  onChange: (valor: string | undefined) => void;
}) {
  return (
    <div className="w-60">
      <SelectorBuscable
        id={id}
        opciones={[{ valor: TODOS, etiqueta: todos }, ...opciones]}
        valor={valor ?? TODOS}
        onChange={(nuevo) => onChange(nuevo === TODOS ? undefined : nuevo)}
        marcador={todos}
      />
    </div>
  );
}

function CamposRango({
  id,
  titulo,
  rango,
  onChange,
}: {
  id: string;
  titulo: string;
  rango: RangoFechas;
  onChange: (rango: RangoFechas) => void;
}) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="mb-1.5 text-xs font-medium text-texto">{titulo}</legend>
      <div className="flex flex-col gap-1">
        <Label
          htmlFor={`${id}-desde`}
          className="text-xs font-normal text-texto-secundario"
        >
          Desde
        </Label>
        <Input
          id={`${id}-desde`}
          type="date"
          value={rango.desde ?? ""}
          max={rango.hasta}
          onChange={(evento) =>
            onChange({ ...rango, desde: evento.target.value || undefined })
          }
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label
          htmlFor={`${id}-hasta`}
          className="text-xs font-normal text-texto-secundario"
        >
          Hasta
        </Label>
        <Input
          id={`${id}-hasta`}
          type="date"
          value={rango.hasta ?? ""}
          min={rango.desde}
          onChange={(evento) =>
            onChange({ ...rango, hasta: evento.target.value || undefined })
          }
        />
      </div>
    </fieldset>
  );
}

/** Botón "Fechas" de la barra de filtros: rangos de emisión y de vencimiento. */
export function FiltroFechas({
  id,
  emision,
  vencimiento,
  onChange,
}: {
  id: string;
  emision: RangoFechas;
  vencimiento: RangoFechas;
  onChange: (fechas: { emision: RangoFechas; vencimiento: RangoFechas }) => void;
}) {
  const activos = [emision, vencimiento].filter(rangoActivo).length;
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <CalendarRange aria-hidden />
        Fechas
        {activos > 0 ? (
          <Badge variant="secondary" className="tabular-nums">
            {activos}
          </Badge>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <PopoverHeader>
          <PopoverTitle>Filtrar por fechas</PopoverTitle>
        </PopoverHeader>
        <div className="flex flex-col gap-4">
          <CamposRango
            id={`${id}-emision`}
            titulo="Emisión"
            rango={emision}
            onChange={(rango) => onChange({ emision: rango, vencimiento })}
          />
          <CamposRango
            id={`${id}-vencimiento`}
            titulo="Vencimiento"
            rango={vencimiento}
            onChange={(rango) => onChange({ emision, vencimiento: rango })}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
