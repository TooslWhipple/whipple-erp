"use client";

import { useId, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { EstadoError } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";

/** Estado combinado de las consultas de una sección: carga si falta una y falla si falla una. */
export function estadoDeConsultas(
  consultas: readonly { cargando: boolean; error: Error | null }[],
): { cargando: boolean; error: Error | null } {
  return {
    cargando: consultas.some((consulta) => consulta.cargando),
    error: consultas.find((consulta) => consulta.error !== null)?.error ?? null,
  };
}

/**
 * Una sección del tablero: título, una línea de contexto y su contenido. Cada
 * sección carga por separado; si una de sus consultas falla, solo ella muestra
 * el error con su reintento.
 */
export function BloqueSeccion({
  titulo,
  descripcion,
  error,
  children,
}: {
  titulo: string;
  descripcion?: ReactNode;
  error: Error | null;
  children: ReactNode;
}) {
  const id = useId();
  const clienteConsultas = useQueryClient();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <header className="flex flex-col gap-0.5">
        <h2 id={id} className="text-base font-semibold tracking-[-0.01em] text-texto">
          {titulo}
        </h2>
        {descripcion ? (
          <p className="text-xs text-texto-secundario">{descripcion}</p>
        ) : null}
      </header>
      {error ? (
        <div className="rounded-lg border border-borde bg-superficie">
          <EstadoError
            error={error}
            onReintentar={() =>
              void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
            }
          />
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Esqueleto con el alto de la gráfica que ocupará su lugar. */
export function EsqueletoGrafica({ alto }: { alto: number }) {
  return <Skeleton className="w-full rounded-md" style={{ height: alto }} />;
}

/** Esqueleto de una lista corta de renglones. */
export function EsqueletoLista({ renglones = 5 }: { renglones?: number }) {
  return (
    <div className="flex flex-col gap-3 py-1">
      {Array.from({ length: renglones }, (_, i) => (
        <Skeleton key={i} className="h-4 w-full" />
      ))}
    </div>
  );
}
