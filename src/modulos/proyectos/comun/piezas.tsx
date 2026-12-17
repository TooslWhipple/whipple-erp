"use client";

import type { ReactNode } from "react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { useEsAccesible } from "@/components/layout/use-es-accesible";

/* Piezas compartidas de las pantallas de proyectos. */

/** Un dato de una ficha: etiqueta y valor en dos columnas (`<dl>` en rejilla). */
export function Dato({
  etiqueta,
  children,
  alDerecha = false,
}: {
  etiqueta: string;
  children: ReactNode;
  /** Alinea el valor a la derecha (importes). */
  alDerecha?: boolean;
}) {
  return (
    <>
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd
        className={alDerecha ? "min-w-0 text-right break-words" : "min-w-0 break-words"}
      >
        {children}
      </dd>
    </>
  );
}

/**
 * Enlaces a otras pantallas, solo los que el rol puede abrir (módulo activo,
 * solución prendida y permiso). Sin ninguno accesible, `sinEnlaces`.
 */
export function EnlacesAccesibles({
  enlaces,
  sinEnlaces = null,
}: {
  enlaces: readonly { clave: string; etiqueta: string; ruta: string }[];
  sinEnlaces?: ReactNode;
}) {
  const esAccesible = useEsAccesible();
  const accesibles = enlaces.filter((enlace) => esAccesible(enlace.ruta));
  if (accesibles.length === 0) return sinEnlaces;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {accesibles.map((enlace) => (
        <Link
          key={enlace.clave}
          href={enlace.ruta}
          className={buttonVariants({ variant: "link", size: "sm" })}
        >
          {enlace.etiqueta}
        </Link>
      ))}
    </span>
  );
}
