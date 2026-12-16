"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { TODOS, type Todos } from "../dominio/tipos";

/**
 * Filtro de una lista con la opción «todos» primero; lo comparten las pantallas
 * del módulo (centro, tipo, categoría, zona…).
 */
export function SelectorFiltro<T extends string>({
  etiqueta,
  todos,
  opciones,
  valor,
  onChange,
}: {
  /** Nombre accesible del filtro. */
  etiqueta: string;
  /** Texto de la opción sin filtro: «Todos los centros». */
  todos: string;
  opciones: readonly { valor: T; etiqueta: string }[];
  valor: T | Todos;
  onChange: (valor: T | Todos) => void;
}) {
  const items: Record<string, string> = {
    [TODOS]: todos,
    ...Object.fromEntries(opciones.map((o) => [o.valor, o.etiqueta])),
  };
  return (
    <Select<string>
      items={items}
      value={valor}
      onValueChange={(nuevo) =>
        onChange(opciones.find((o) => o.valor === nuevo)?.valor ?? TODOS)
      }
    >
      <SelectTrigger size="sm" aria-label={etiqueta} className="w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={TODOS}>{todos}</SelectItem>
        {opciones.map((o) => (
          <SelectItem key={o.valor} value={o.valor}>
            {o.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
