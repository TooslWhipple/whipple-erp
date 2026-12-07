import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Vista vacía: icono en un círculo hundido, una frase y la acción para crear el primero. */
export function EmptyState({
  icono: Icono,
  titulo,
  descripcion,
  accion,
}: {
  icono: LucideIcon;
  titulo: string;
  descripcion?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-superficie-hundida text-texto-secundario">
        <Icono aria-hidden className="size-4" />
      </span>
      <div className="max-w-sm space-y-1">
        <p className="text-sm font-medium text-texto">{titulo}</p>
        {descripcion ? (
          <p className="text-sm text-texto-secundario">{descripcion}</p>
        ) : null}
      </div>
      {accion ? <div className="pt-1">{accion}</div> : null}
    </div>
  );
}
