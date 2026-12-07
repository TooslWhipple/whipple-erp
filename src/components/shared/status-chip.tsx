import { cn } from "@/lib/utils";

/** Tono de un estado de negocio; cada módulo mapea sus estados a estos tonos. */
export type TonoChip = "verde" | "ambar" | "rojo" | "azul" | "morado" | "neutro";

/** Clase de fondo de cada tono (punto, barra o marcador). */
export const FONDO_TONO: Record<TonoChip, string> = {
  verde: "bg-exito",
  ambar: "bg-atencion",
  rojo: "bg-peligro",
  azul: "bg-informacion",
  morado: "bg-nuevo",
  neutro: "bg-neutro",
};

/** Estado de negocio: punto de 6 px del tono más su texto, en una etiqueta con borde. */
export function StatusChip({ tono, etiqueta }: { tono: TonoChip; etiqueta: string }) {
  return (
    <span className="inline-flex h-5 max-w-full items-center gap-1.5 rounded-md border border-borde bg-superficie px-1.5 text-xs font-medium whitespace-nowrap text-texto">
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", FONDO_TONO[tono])}
      />
      <span className="truncate">{etiqueta}</span>
    </span>
  );
}
