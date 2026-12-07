"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { CUALQUIER_VENDEDOR } from "../dominio/visibilidad";

/** Quién mira las pantallas de ventas y si ve al equipo (decisión 7). */
export function useAlcanceVentas(): {
  usuarioId: string | undefined;
  verEquipo: boolean;
} {
  const { usuario } = useSesion();
  const verEquipo = usePermiso("ventas.vendedores.ver-equipo");
  return { usuarioId: usuario?.id, verEquipo };
}

/** Renglón de un inspector o de un detalle: etiqueta a la izquierda y el dato a la derecha. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

/** Dato opcional que no se capturó. */
export function SinDato() {
  return <span className="text-texto-terciario">Sin capturar</span>;
}

/** Enlace de regreso a una lista, para el detalle que no se encuentra. */
export function VolverA({ href, texto }: { href: string; texto: string }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      {texto}
    </Link>
  );
}

/** Esqueleto de un documento mientras carga. */
export function CargandoDocumento() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="mx-auto h-[480px] w-full max-w-[816px] rounded-lg" />
    </div>
  );
}

/** Filtro de vendedor de las listas; solo lo pinta quien ve al equipo. */
export function FiltroVendedor({
  vendedores,
  valor,
  onChange,
}: {
  vendedores: readonly Usuario[];
  valor: string;
  onChange: (valor: string) => void;
}) {
  return (
    <Select
      items={{
        [CUALQUIER_VENDEDOR]: "Todos los vendedores",
        ...Object.fromEntries(vendedores.map((usuario) => [usuario.id, usuario.nombre])),
      }}
      value={valor}
      onValueChange={(nuevo) => onChange(nuevo ?? CUALQUIER_VENDEDOR)}
    >
      <SelectTrigger size="sm" aria-label="Filtrar por vendedor" className="w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={CUALQUIER_VENDEDOR}>Todos los vendedores</SelectItem>
        {vendedores.map((usuario) => (
          <SelectItem key={usuario.id} value={usuario.id}>
            {usuario.nombre}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
