"use client";

import { MoneyAmount, StatusChip } from "@/components/shared";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_TEMPERATURA,
  TONO_TEMPERATURA,
  diasSinContacto,
  temperaturaProspecto,
} from "../dominio/prospectos";
import type { Prospecto } from "../dominio/tipos";

/** Tarjeta del tablero: empresa, contacto, valor, vendedor y temperatura con texto. */
export function TarjetaProspecto({
  prospecto,
  nombreVendedor,
  hoy,
  onAbrir,
}: {
  prospecto: Prospecto;
  nombreVendedor: string | undefined;
  hoy: FechaISO;
  onAbrir: () => void;
}) {
  const dias = diasSinContacto(prospecto, hoy);
  const temperatura = temperaturaProspecto(dias);
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="-m-3 flex w-[calc(100%+1.5rem)] flex-col gap-2 rounded-md p-3 text-left transition-colors duration-150 hover:bg-superficie-hundida"
    >
      <span className="space-y-0.5">
        <span className="block truncate font-medium text-texto">{prospecto.empresa}</span>
        <span className="block truncate text-xs text-texto-secundario">
          {prospecto.contacto}
        </span>
      </span>
      <MoneyAmount valor={prospecto.valorEstimado} className="text-sm font-medium" />
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-texto-secundario">
          {nombreVendedor ?? "Sin vendedor"}
        </span>
        {temperatura ? (
          <StatusChip
            tono={TONO_TEMPERATURA[temperatura]}
            etiqueta={
              dias !== null && dias > 0
                ? `${ETIQUETA_TEMPERATURA[temperatura]} · ${dias} d`
                : ETIQUETA_TEMPERATURA[temperatura]
            }
          />
        ) : null}
      </span>
    </button>
  );
}
