"use client";

import { useState, type ReactNode } from "react";
import { ChevronsUpDown } from "lucide-react";

import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { normalizarBusqueda } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

export interface OpcionSelector {
  valor: string;
  etiqueta: string;
  descripcion?: string;
}

/** Selector con búsqueda para catálogos largos (clientes, proveedores, productos). */
export function SelectorBuscable({
  id,
  opciones,
  valor,
  onChange,
  marcador,
  vacio = "Sin coincidencias.",
  disabled,
  "aria-invalid": invalido,
}: {
  id: string;
  opciones: readonly OpcionSelector[];
  valor: string | undefined;
  onChange: (valor: string) => void;
  marcador: string;
  vacio?: ReactNode;
  disabled?: boolean;
  "aria-invalid"?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const elegida = opciones.find((opcion) => opcion.valor === valor);

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        aria-invalid={invalido}
        className={cn(
          "flex h-control w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border border-borde-fuerte bg-superficie pr-2 pl-2.5 text-left text-sm transition-colors duration-150 ease-salida hover:border-texto-terciario disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-peligro",
          elegida ? "text-texto" : "text-texto-terciario",
        )}
      >
        <span className="truncate">{elegida ? elegida.etiqueta : marcador}</span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-texto-secundario" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-0">
        <Command
          filter={(valorItem, busqueda, palabras) => {
            const texto = normalizarBusqueda(`${valorItem} ${palabras?.join(" ") ?? ""}`);
            return texto.includes(normalizarBusqueda(busqueda)) ? 1 : 0;
          }}
        >
          <CommandInput placeholder="Buscar…" />
          <CommandList>
            <CommandEmpty>{vacio}</CommandEmpty>
            {opciones.map((opcion) => (
              <CommandItem
                key={opcion.valor}
                value={opcion.valor}
                keywords={[opcion.etiqueta, opcion.descripcion ?? ""]}
                data-checked={opcion.valor === valor}
                onSelect={() => {
                  onChange(opcion.valor);
                  setAbierto(false);
                }}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{opcion.etiqueta}</span>
                  {opcion.descripcion ? (
                    <span className="truncate text-xs text-texto-secundario">
                      {opcion.descripcion}
                    </span>
                  ) : null}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
