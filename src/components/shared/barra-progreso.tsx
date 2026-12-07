import { formatPorcentaje } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { FONDO_TONO, type TonoChip } from "./status-chip";

/** Barra de avance de 0 a 1 con su porcentaje; `etiqueta` es su nombre accesible. */
export function BarraProgreso({
  valor,
  tono = "marca",
  etiqueta,
}: {
  /** Fracción de 0 a 1 (se recorta a ese rango). */
  valor: number;
  tono?: TonoChip | "marca";
  etiqueta: string;
}) {
  const fraccion = Math.min(1, Math.max(0, Number.isFinite(valor) ? valor : 0));
  return (
    <div className="flex min-w-24 items-center gap-2">
      <div
        role="progressbar"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraccion * 100)}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-superficie-hundida"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-180 ease-salida",
            tono === "marca" ? "bg-marca" : FONDO_TONO[tono],
          )}
          style={{ width: `${fraccion * 100}%` }}
        />
      </div>
      <span className="w-11 shrink-0 text-right text-xs text-texto-secundario tabular-nums">
        {formatPorcentaje(fraccion, 0)}
      </span>
    </div>
  );
}
