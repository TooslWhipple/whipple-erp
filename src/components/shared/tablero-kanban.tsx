import type { ReactNode } from "react";

import { formatNumero } from "@/nucleo/formato";

/** Tablero por columnas (etapas); cada tarjeta la pinta quien lo usa. */
export function TableroKanban<T>({
  columnas,
  clave,
  renderTarjeta,
  vacio = "Sin registros",
  etiqueta,
}: {
  columnas: readonly { id: string; titulo: string; items: readonly T[] }[];
  clave: (item: T) => string;
  renderTarjeta: (item: T) => ReactNode;
  vacio?: ReactNode;
  etiqueta: string;
}) {
  return (
    <div role="region" aria-label={etiqueta} className="flex gap-3 overflow-x-auto pb-2">
      {columnas.map((columna) => (
        <section
          key={columna.id}
          aria-label={columna.titulo}
          className="flex w-72 shrink-0 flex-col rounded-lg border border-borde bg-superficie-hundida"
        >
          <header className="flex h-10 items-center justify-between px-3">
            <h3 className="text-xs font-medium text-texto">{columna.titulo}</h3>
            <span className="text-xs text-texto-secundario tabular-nums">
              {formatNumero(columna.items.length)}
            </span>
          </header>
          {columna.items.length === 0 ? (
            <p className="px-3 pb-4 text-xs text-texto-terciario">{vacio}</p>
          ) : (
            <ul className="flex flex-col gap-2 px-2 pb-2">
              {columna.items.map((item) => (
                <li
                  key={clave(item)}
                  className="rounded-md border border-borde bg-superficie p-3 text-sm text-texto"
                >
                  {renderTarjeta(item)}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
