import { CircleCheck, CircleX, ShieldCheck } from "lucide-react";

import { SectionCard, StatusChip, type TonoChip } from "@/components/shared";
import { cn } from "@/lib/utils";

import { contratoDesbloqueado } from "../dominio/candados";
import type { Candado, EstadoCandado } from "../dominio/tipos";

const ETIQUETA_ESTADO: Record<EstadoCandado, string> = {
  CUMPLE: "Cumple",
  EXCEPCION: "Excepción",
  FALLA: "Falla",
};

const TONO_ESTADO: Record<EstadoCandado, TonoChip> = {
  CUMPLE: "verde",
  EXCEPCION: "morado",
  FALLA: "rojo",
};

const ICONO = {
  CUMPLE: CircleCheck,
  EXCEPCION: ShieldCheck,
  FALLA: CircleX,
} as const;

const COLOR_ICONO: Record<EstadoCandado, string> = {
  CUMPLE: "text-exito",
  EXCEPCION: "text-nuevo",
  FALLA: "text-peligro",
};

/** Los cinco candados con el porqué de cada uno (decisión 6). */
export function PanelCandados({ candados }: { candados: readonly Candado[] }) {
  const desbloqueado = contratoDesbloqueado(candados);
  return (
    <SectionCard
      titulo="Candados del contrato"
      extra={
        <StatusChip
          tono={desbloqueado ? "verde" : "rojo"}
          etiqueta={desbloqueado ? "Contrato desbloqueado" : "Contrato bloqueado"}
        />
      }
    >
      <ul className="divide-y divide-borde">
        {candados.map((candado) => {
          const Icono = ICONO[candado.estado];
          return (
            <li
              key={candado.id}
              className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
            >
              <Icono
                aria-hidden
                className={cn("mt-0.5 size-4 shrink-0", COLOR_ICONO[candado.estado])}
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-medium text-texto">{candado.nombre}</p>
                <p className="text-texto-secundario">{candado.detalle}</p>
              </div>
              <StatusChip
                tono={TONO_ESTADO[candado.estado]}
                etiqueta={ETIQUETA_ESTADO[candado.estado]}
              />
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
