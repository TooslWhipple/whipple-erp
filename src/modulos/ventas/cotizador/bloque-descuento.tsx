"use client";

import { MotivoDeshabilitado, SectionCard, StatusChip } from "@/components/shared";
import { Slider } from "@/components/ui/slider";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import {
  INCREMENTO_DESCUENTO_COTIZADOR,
  OBJETIVO_DE_RESPUESTA_HORAS,
  TOPE_DESCUENTO_COTIZADOR,
  type ResumenDelCotizador,
} from "../dominio/cotizador";
import { TRAMOS_DE_DESCUENTO, quienAprueba, textoDeAprobacion } from "./agregados";

const ID_MOTIVO = "cotizador-descuento-motivo";

/**
 * «Descuento y aprobación»: el deslizador de 0 al tope, la barra de tramos
 * con el que toca marcado, quién aprueba y el objetivo de respuesta.
 */
export function BloqueDescuento({
  porcentaje,
  onCambiar,
  resumen,
  motivoDeshabilitado,
}: {
  porcentaje: number;
  onCambiar: (porcentaje: number) => void;
  resumen: Pick<ResumenDelCotizador, "pasos" | "tramo">;
  /** Si viene, el deslizador queda deshabilitado y lo dice. */
  motivoDeshabilitado?: string;
}) {
  const { tramo } = resumen;
  // Dos niveles sin estar en el tramo de Dirección: los pide el margen bajo el piso.
  const porMargen = resumen.pasos.length === 2 && tramo !== "DIRECCION";
  return (
    <SectionCard
      titulo="Descuento y aprobación"
      extra={<StatusChip tono="neutro" etiqueta={textoDeAprobacion(resumen.pasos)} />}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-texto">Descuento sobre lista</span>
            <span className="text-lg font-semibold text-texto tabular-nums">
              {formatNumero(porcentaje)}%
            </span>
          </div>
          <Slider
            etiqueta="Descuento sobre lista"
            min={0}
            max={TOPE_DESCUENTO_COTIZADOR}
            step={INCREMENTO_DESCUENTO_COTIZADOR}
            value={porcentaje}
            onValueChange={onCambiar}
            disabled={motivoDeshabilitado !== undefined}
          />
          <div className="flex justify-between text-xs text-texto-terciario tabular-nums">
            <span>0%</span>
            <span>{TOPE_DESCUENTO_COTIZADOR}%</span>
          </div>
          {motivoDeshabilitado ? (
            <MotivoDeshabilitado id={ID_MOTIVO} motivo={motivoDeshabilitado} />
          ) : null}
        </div>
        <ol className="grid grid-cols-3 gap-1" aria-label="Tramos de aprobación">
          {TRAMOS_DE_DESCUENTO.map((segmento) => {
            const activo = segmento.tramo === tramo;
            return (
              <li
                key={segmento.tramo}
                aria-current={activo ? "step" : undefined}
                className="flex min-w-0 flex-col gap-1"
              >
                <span
                  className={cn(
                    "h-1.5 rounded-full",
                    activo ? "bg-marca" : "bg-superficie-hundida",
                  )}
                />
                <span
                  className={cn(
                    "text-xs break-words",
                    activo ? "font-medium text-texto" : "text-texto-secundario",
                  )}
                >
                  {segmento.rango}
                </span>
                <span className="text-xs break-words text-texto-terciario">
                  {segmento.quien}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col gap-1 rounded-md bg-superficie-hundida px-3 py-2 text-xs text-texto-secundario">
          <span className="text-sm text-texto">{quienAprueba(resumen.pasos)}</span>
          {porMargen ? (
            <span>
              El margen bajo el piso pide los dos niveles aunque el descuento sea menor.
            </span>
          ) : null}
          <span>
            Objetivo de respuesta:{" "}
            {formatCantidad(OBJETIVO_DE_RESPUESTA_HORAS, "hora", "horas")}.
          </span>
        </div>
      </div>
    </SectionCard>
  );
}
