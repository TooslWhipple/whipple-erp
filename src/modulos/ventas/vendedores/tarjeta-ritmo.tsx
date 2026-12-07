import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { BarraProgreso, MoneyAmount, SectionCard } from "@/components/shared";
import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

/**
 * Venta del mes contra la meta, con el ritmo en porcentaje y flecha. Sin meta
 * (o con meta 0) dice "Sin meta" y no divide entre cero.
 */
export function TarjetaRitmo({
  titulo,
  venta,
  meta,
  ritmo,
}: {
  titulo: string;
  venta: number;
  meta: number | undefined;
  ritmo: number | null;
}) {
  const sinMeta = ritmo === null || meta === undefined || meta <= 0;
  const Flecha = ritmo !== null && ritmo < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <SectionCard titulo={titulo}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <MoneyAmount
            valor={venta}
            className="text-2xl leading-8 font-semibold tracking-[-0.01em]"
          />
          {sinMeta ? (
            <span className="text-sm text-texto-secundario">Sin meta</span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-sm font-medium tabular-nums",
                ritmo >= 0 ? "text-exito" : "text-peligro",
              )}
            >
              <Flecha aria-hidden className="size-4" />
              {formatPorcentaje(Math.abs(ritmo), 1)} {ritmo >= 0 ? "arriba" : "abajo"} de
              la meta
            </span>
          )}
        </div>
        {sinMeta ? (
          <p className="text-sm text-texto-secundario">
            Aún no hay meta para este mes; quien edita metas puede fijarla.
          </p>
        ) : (
          <>
            <BarraProgreso
              valor={venta / meta}
              tono={ritmo >= 0 ? "verde" : "ambar"}
              etiqueta="Avance contra la meta"
            />
            <p className="text-sm text-texto-secundario">
              Meta del mes: <span className="tabular-nums">{formatMoneda(meta)}</span>
            </p>
          </>
        )}
      </div>
    </SectionCard>
  );
}
