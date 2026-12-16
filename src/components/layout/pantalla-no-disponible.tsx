import Link from "next/link";
import { Ban, Lock, PowerOff, ToggleLeft } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";

const TEXTOS = {
  apagado: {
    icono: PowerOff,
    titulo: "Este módulo no está disponible",
    descripcion:
      "Está apagado para esta empresa. Un administrador puede prenderlo en el Catálogo de soluciones.",
  },
  "solucion-apagada": {
    icono: ToggleLeft,
    titulo: "Esta pantalla no está disponible",
    descripcion:
      "Su solución está apagada para esta empresa. Un administrador puede prenderla en el Catálogo de soluciones.",
  },
  "sin-permiso": {
    icono: Lock,
    titulo: "Sin permiso",
    descripcion:
      "Tu rol no tiene acceso a esta pantalla. Pide acceso a un administrador.",
  },
  "no-existe": {
    icono: Ban,
    titulo: "Pantalla no disponible",
    descripcion: "Esta pantalla no existe o todavía no está lista.",
  },
} as const;

/** Lo que se pinta dentro del cascarón cuando la ruta no se puede mostrar. */
export function PantallaNoDisponible({ motivo }: { motivo: keyof typeof TEXTOS }) {
  const texto = TEXTOS[motivo];
  return (
    <div className="rounded-lg border border-borde bg-superficie">
      <EmptyState
        icono={texto.icono}
        titulo={texto.titulo}
        descripcion={texto.descripcion}
        accion={
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Ir a mi inicio
          </Link>
        }
      />
    </div>
  );
}
