import { Info } from "lucide-react";

/**
 * Motivo visible de una acción deshabilitada. Un `title` no sirve: el botón
 * deshabilitado no recibe el puntero y los lectores de pantalla no lo leen.
 * El botón lo enlaza con `aria-describedby={id}`.
 */
export function MotivoDeshabilitado({ id, motivo }: { id: string; motivo: string }) {
  return (
    <span id={id} className="flex items-center gap-1 text-xs text-texto-secundario">
      <Info aria-hidden className="size-3.5 shrink-0" />
      {motivo}
    </span>
  );
}
