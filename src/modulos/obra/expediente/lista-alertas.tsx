import { SectionCard, StatusChip, type TonoChip } from "@/components/shared";
import { formatNumero } from "@/nucleo/formato";

import type { AlertaObra, NivelAlerta } from "../dominio/obra";

const CHIP_NIVEL: Readonly<Record<NivelAlerta, { tono: TonoChip; etiqueta: string }>> = {
  ROJO: { tono: "rojo", etiqueta: "Crítica" },
  AMBAR: { tono: "ambar", etiqueta: "Atención" },
};

/** Alertas de la obra, de la más grave a la menos: nivel y qué señalan. */
export function ListaAlertas({ alertas }: { alertas: readonly AlertaObra[] }) {
  return (
    <SectionCard
      titulo="Alertas"
      extra={
        <span className="text-xs text-texto-secundario tabular-nums">
          {formatNumero(alertas.length)}
        </span>
      }
    >
      {alertas.length === 0 ? (
        <p className="text-sm text-texto-secundario">
          Sin alertas: la obra va en tiempo y todos los contratos reportaron su corte.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-borde">
          {alertas.map((alerta) => (
            <li
              key={alerta.id}
              className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <span className="shrink-0 pt-0.5">
                <StatusChip
                  tono={CHIP_NIVEL[alerta.nivel].tono}
                  etiqueta={CHIP_NIVEL[alerta.nivel].etiqueta}
                />
              </span>
              <p className="text-sm text-texto">{alerta.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
