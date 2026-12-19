"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type TonoKpi = "neutro" | "positivo" | "alerta" | "peligro";

const TEXTO_TONO: Record<TonoKpi, string> = {
  neutro: "text-texto-secundario",
  positivo: "text-exito",
  alerta: "text-atencion",
  peligro: "text-peligro",
};

/**
 * Franja de indicadores: una sola superficie con borde, dividida en celdas por
 * líneas de 1 px. Una columna bajo 640 px (`sm`) para que la cifra quepa en
 * teléfono, dos hasta 1024 px y, desde `lg`, una celda por indicador en fila
 * (`lg:grid-flow-col lg:grid-cols-none`).
 */
export function KpiRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-borde bg-borde sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
      {children}
    </div>
  );
}

/**
 * Celda de la franja: etiqueta de 12 px, cifra de 24 px y la comparación con
 * flecha. Con `href` la celda entera navega; con `onClick` filtra.
 */
export function KpiCard({
  etiqueta,
  valor,
  delta,
  subtexto,
  tono = "neutro",
  cargando,
  href,
  onClick,
  activo,
}: {
  etiqueta: string;
  valor: ReactNode;
  delta?: { texto: string; direccion: "sube" | "baja"; tono?: TonoKpi };
  subtexto?: ReactNode;
  tono?: TonoKpi;
  cargando?: boolean;
  href?: string;
  onClick?: () => void;
  activo?: boolean;
}) {
  const interactiva = href !== undefined || onClick !== undefined;
  const Flecha = delta?.direccion === "baja" ? ArrowDownRight : ArrowUpRight;
  const contenido = (
    <>
      <span className="text-xs font-medium text-texto-secundario">{etiqueta}</span>
      {cargando ? (
        <>
          <Skeleton className="mt-1.5 h-6 w-28" />
          <Skeleton className="mt-2 h-3 w-20" />
        </>
      ) : (
        <>
          <span
            className={cn(
              "mt-1 text-2xl leading-8 font-semibold tracking-[-0.01em] break-words tabular-nums",
              tono === "neutro" ? "text-texto" : TEXTO_TONO[tono],
            )}
          >
            {valor}
          </span>
          {delta || subtexto ? (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              {delta ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 font-medium tabular-nums",
                    TEXTO_TONO[delta.tono ?? "neutro"],
                  )}
                >
                  <Flecha aria-hidden className="size-3.5" />
                  {delta.texto}
                </span>
              ) : null}
              {subtexto ? <span className="text-texto-terciario">{subtexto}</span> : null}
            </span>
          ) : null}
        </>
      )}
    </>
  );
  const clases = cn(
    "relative flex min-w-0 flex-col bg-superficie px-4 py-3 text-left transition-colors duration-150 ease-salida",
    interactiva && "cursor-pointer hover:bg-superficie-hundida",
    activo &&
      "bg-marca-sutil before:absolute before:inset-x-0 before:bottom-0 before:h-0.5 before:bg-marca hover:bg-marca-sutil",
  );

  if (href !== undefined) {
    return (
      <Link href={href} className={clases}>
        {contenido}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={activo ?? false}
        className={clases}
      >
        {contenido}
      </button>
    );
  }
  return <div className={clases}>{contenido}</div>;
}
