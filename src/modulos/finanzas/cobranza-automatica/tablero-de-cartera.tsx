"use client";

import { MoneyAmount, StatusChip, TableroKanban } from "@/components/shared";

import {
  ETIQUETA_ETAPA_GESTION,
  TONO_ETAPA_GESTION,
  type TarjetaDeCartera,
} from "../dominio/cobranza";
import type { ColumnaTablero } from "./agregados";

/**
 * El tablero de cartera: columnas por antigüedad o por etapa de gestión;
 * cada tarjeta con cliente, folio, saldo y chip de etapa.
 */
export function TableroDeCartera({
  columnas,
  etiqueta,
}: {
  columnas: readonly ColumnaTablero[];
  etiqueta: string;
}) {
  return (
    <TableroKanban<TarjetaDeCartera>
      etiqueta={etiqueta}
      columnas={columnas}
      clave={(tarjeta) => tarjeta.cuenta.id}
      vacio="Sin cuentas"
      renderTarjeta={(tarjeta) => (
        <div className="flex flex-col gap-1.5 rounded-md border border-borde bg-superficie p-3 text-sm">
          <span className="truncate font-medium">{tarjeta.cliente}</span>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-texto-secundario">
              {tarjeta.cuenta.folio}
            </span>
            <MoneyAmount valor={tarjeta.cuenta.saldo} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <StatusChip
              tono={TONO_ETAPA_GESTION[tarjeta.etapa]}
              etiqueta={ETIQUETA_ETAPA_GESTION[tarjeta.etapa]}
            />
            {tarjeta.diasVencida > 0 ? (
              <span className="text-xs text-peligro tabular-nums">
                {tarjeta.diasVencida} {tarjeta.diasVencida === 1 ? "día" : "días"}
              </span>
            ) : null}
          </div>
        </div>
      )}
    />
  );
}
