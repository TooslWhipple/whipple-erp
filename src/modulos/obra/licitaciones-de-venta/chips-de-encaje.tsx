import { StatusChip } from "@/components/shared";
import { cn } from "@/lib/utils";

import {
  CRITERIOS_DE_ENCAJE,
  criteriosCumplidos,
  nivelDeEncaje,
  type ValoracionDeCriterio,
} from "../dominio/licitaciones-de-venta";
import { TEXTO_NIVEL_DE_ENCAJE } from "./agregados";

const ETIQUETA_DE_CRITERIO = new Map(CRITERIOS_DE_ENCAJE.map((c) => [c.id, c.etiqueta]));

/**
 * Los cuatro criterios de la captura: «✓» si cumple y «!» si es un punto a
 * resolver. El lector de pantalla oye el criterio y si cumple, no el signo.
 */
export function ChipsDeEncaje({
  valoraciones,
}: {
  valoraciones: readonly ValoracionDeCriterio[];
}) {
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Criterios de encaje">
      {criteriosCumplidos(valoraciones).map(({ criterio, cumple }) => {
        const etiqueta = ETIQUETA_DE_CRITERIO.get(criterio) ?? criterio;
        return (
          <li key={criterio} className="max-w-full">
            <span className="sr-only">
              {etiqueta}: {cumple ? "cumple" : "punto a resolver"}
            </span>
            <span aria-hidden>
              <StatusChip
                tono={cumple ? "verde" : "ambar"}
                etiqueta={`${cumple ? "✓" : "!"} ${etiqueta}`}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** El encaje de 0 a 100 con el color de su nivel. */
export function NumeroDeEncaje({ encaje }: { encaje: number }) {
  return (
    <span
      className={cn(
        "inline-flex h-control min-w-10 shrink-0 items-center justify-center rounded-md border border-borde bg-superficie px-1.5 text-base font-semibold tabular-nums",
        TEXTO_NIVEL_DE_ENCAJE[nivelDeEncaje(encaje)],
      )}
    >
      <span className="sr-only">Encaje </span>
      {encaje}
    </span>
  );
}
