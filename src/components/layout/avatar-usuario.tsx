import { cn } from "@/lib/utils";

import { iniciales } from "./navegacion";

/** Avatar con las iniciales del usuario sobre el fondo sutil de la marca. */
export function AvatarUsuario({
  nombre,
  tamano = "md",
}: {
  nombre: string;
  tamano?: "md" | "lg";
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-marca-sutil font-semibold text-marca select-none",
        tamano === "md" ? "size-7 text-xs" : "size-9 text-sm",
      )}
    >
      {iniciales(nombre)}
    </span>
  );
}
