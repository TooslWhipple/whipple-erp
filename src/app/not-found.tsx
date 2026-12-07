import Link from "next/link";
import { Ban } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";

export default function NoEncontrada() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-fondo p-6">
      <div className="w-full max-w-md rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={Ban}
          titulo="Página no encontrada"
          descripcion="La dirección no existe o cambió."
          accion={
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              Ir a mi inicio
            </Link>
          }
        />
      </div>
    </main>
  );
}
