"use client";

import type { ReactNode } from "react";

/* Piezas compartidas de las pantallas de comercio exterior. */

/** Un dato del detalle: etiqueta y valor en dos columnas (`<dl>` en rejilla). */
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
