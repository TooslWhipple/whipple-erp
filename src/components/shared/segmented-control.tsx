"use client";

import { cn } from "@/lib/utils";

/** Conmutador de pocas opciones excluyentes, sobre superficie hundida. */
export function SegmentedControl<T extends string>({
  opciones,
  valor,
  onChange,
  etiqueta,
}: {
  opciones: readonly { valor: T; etiqueta: string }[];
  valor: T;
  onChange: (valor: T) => void;
  etiqueta: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={etiqueta}
      className="inline-flex h-control items-center gap-0.5 rounded-md bg-superficie-hundida p-0.5"
    >
      {opciones.map((opcion) => {
        const activa = opcion.valor === valor;
        return (
          <button
            key={opcion.valor}
            type="button"
            role="radio"
            aria-checked={activa}
            onClick={() => onChange(opcion.valor)}
            className={cn(
              "h-full cursor-pointer rounded-md px-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-salida",
              activa
                ? "bg-superficie text-texto ring-1 ring-borde"
                : "text-texto-secundario hover:text-texto",
            )}
          >
            {opcion.etiqueta}
          </button>
        );
      })}
    </div>
  );
}
