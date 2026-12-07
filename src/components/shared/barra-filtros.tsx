"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatNumero } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

/**
 * Línea de filtros sobre la tabla: pestañas (`PillsFiltro`) y controles
 * compactos, con "Limpiar filtros" cuando hay alguno activo.
 */
export function BarraFiltros({
  children,
  onLimpiar,
}: {
  children: ReactNode;
  /** Si se pasa, hay filtros activos y aparece "Limpiar filtros". */
  onLimpiar?: () => void;
}) {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 border-b border-borde">
      {children}
      {onLimpiar ? (
        <Button variant="ghost" size="sm" onClick={onLimpiar} className="ml-auto">
          <X aria-hidden />
          Limpiar filtros
        </Button>
      ) : null}
    </div>
  );
}

/** Pestañas de filtro con subrayado del color de marca y su conteo. */
export function PillsFiltro<T extends string>({
  opciones,
  valor,
  onChange,
  etiqueta,
}: {
  opciones: readonly { valor: T; etiqueta: string; conteo?: number }[];
  valor: T;
  onChange: (valor: T) => void;
  etiqueta: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={etiqueta}
      className="-mb-px flex items-stretch gap-5 self-stretch overflow-x-auto"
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
              "relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-salida max-lg:h-11",
              activa
                ? "border-marca text-texto"
                : "border-transparent text-texto-secundario hover:text-texto",
            )}
          >
            {opcion.etiqueta}
            {opcion.conteo !== undefined ? (
              <span className="text-xs font-normal text-texto-secundario tabular-nums">
                {formatNumero(opcion.conteo)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
