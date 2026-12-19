"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, type LucideIcon } from "lucide-react";

import { EmptyState, EstadoError } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { veTodasLasCotizaciones } from "./dominio/cotizacion";

/*
 * Piezas de pantalla que comparten cotizaciones, contratos y terrenos.
 */

/** Quién mira las cotizaciones y si las ve todas o solo las suyas (decisión 10). */
export function useAlcanceCotizaciones(): {
  usuarioId: string | undefined;
  veTodas: boolean;
} {
  const { usuario, rol } = useSesion();
  return {
    usuarioId: usuario?.id,
    veTodas: veTodasLasCotizaciones((codigo) => puede(rol, codigo)),
  };
}

/** Renglón de un detalle: etiqueta a la izquierda y el dato a la derecha. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[148px_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

/** Dato opcional que no se capturó. */
export function SinDato({ texto = "Sin capturar" }: { texto?: string }) {
  return <span className="text-texto-terciario">{texto}</span>;
}

/** Enlace de regreso a una lista. */
export function VolverA({ href, texto }: { href: string; texto: string }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      {texto}
    </Link>
  );
}

/** Esqueleto de una pantalla de detalle mientras carga. */
export function CargandoDetalle() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <Skeleton className="h-6 w-80" />
      <Skeleton className="h-24 w-full rounded-lg" />
      <Skeleton className="h-96 w-full rounded-lg" />
    </div>
  );
}

/** Error al leer datos, con el botón de reintentar. */
export function ErrorDeDatos({ error }: { error: Error }) {
  const clienteConsultas = useQueryClient();
  return (
    <EstadoError
      error={error}
      onReintentar={() =>
        void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
      }
    />
  );
}

/** Estado vacío de un detalle que no se encontró o que no le toca al usuario. */
export function DetalleVacio({
  icono,
  titulo,
  descripcion,
  volver,
}: {
  icono: LucideIcon;
  titulo: string;
  descripcion: string;
  volver: { href: string; texto: string };
}) {
  return (
    <div className="rounded-lg border border-borde bg-superficie">
      <EmptyState
        icono={icono}
        titulo={titulo}
        descripcion={descripcion}
        accion={<VolverA href={volver.href} texto={volver.texto} />}
      />
    </div>
  );
}
