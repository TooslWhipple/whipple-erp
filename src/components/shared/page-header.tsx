import type { ReactNode } from "react";

import { formatNumero } from "@/nucleo/formato";

/** Encabezado de pantalla: título de 20 px con el conteo al lado, descripción y acciones. */
export function PageHeader({
  titulo,
  conteo,
  descripcion,
  acciones,
}: {
  titulo: string;
  conteo?: number;
  descripcion?: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 space-y-1">
        <h1 className="flex items-baseline gap-2 text-xl font-semibold tracking-[-0.01em] text-texto">
          <span className="truncate">{titulo}</span>
          {conteo !== undefined ? (
            <span className="text-base font-normal text-texto-secundario tabular-nums">
              {formatNumero(conteo)}
            </span>
          ) : null}
        </h1>
        {descripcion ? (
          <p className="text-sm text-texto-secundario">{descripcion}</p>
        ) : null}
      </div>
      {acciones ? (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          {acciones}
        </div>
      ) : null}
    </header>
  );
}
