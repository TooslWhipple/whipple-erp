"use client";

import { useWatch, type UseFormReturn } from "react-hook-form";

import { MoneyAmount } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatNumero } from "@/nucleo/formato";

import { montoDePrecios } from "../dominio/licitacion";
import type { ConceptoLicitacion } from "../dominio/tipos";
import {
  preciosDeCaptura,
  type RespuestaFormulario,
  type RespuestaValidada,
} from "./esquemas";

/**
 * Captura de precios unitarios por concepto con el total calculado. La usan
 * control de obra (a nombre de un contratista) y el portal del contratista.
 */
export function FormularioPrecios({
  conceptos,
  form,
  prefijoId,
}: {
  conceptos: readonly ConceptoLicitacion[];
  form: UseFormReturn<RespuestaFormulario, unknown, RespuestaValidada>;
  prefijoId: string;
}) {
  const { errors } = form.formState;
  const captura = useWatch({ control: form.control, name: "precios" });
  const precios = preciosDeCaptura(conceptos, captura ?? {}).filter((p) =>
    Number.isFinite(p.precioUnitario),
  );
  const total = montoDePrecios(conceptos, precios);

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-lg border border-borde">
        <table className="w-full text-sm">
          <caption className="sr-only">Precio unitario por concepto</caption>
          <thead className="bg-superficie-hundida text-xs text-texto-secundario">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Concepto
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Volumen
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Precio unitario
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Importe
              </th>
            </tr>
          </thead>
          <tbody>
            {conceptos.map((concepto) => {
              const id = `${prefijoId}-${concepto.id}`;
              const error = errors.precios?.[concepto.id]?.message;
              const precio = precios.find((p) => p.conceptoId === concepto.id);
              return (
                <tr key={concepto.id} className="border-t border-borde align-top">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <label htmlFor={id} className="block">
                      <span className="block font-mono text-xs text-texto-secundario">
                        {concepto.clave}
                      </span>
                      {concepto.descripcion}
                    </label>
                  </th>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                    {formatNumero(concepto.volumen)} {ETIQUETA_UNIDAD[concepto.unidad]}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-col items-end gap-1">
                      <Input
                        id={id}
                        inputMode="decimal"
                        autoComplete="off"
                        className="w-32 text-right tabular-nums"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                        {...form.register(`precios.${concepto.id}`)}
                      />
                      {error ? (
                        <span
                          id={`${id}-error`}
                          className="text-right text-xs text-peligro"
                        >
                          {error}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {precio ? (
                      <MoneyAmount valor={precio.precioUnitario * concepto.volumen} />
                    ) : (
                      <span className="text-texto-terciario">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-borde bg-superficie-hundida">
              <th scope="row" colSpan={3} className="px-3 py-2 text-right font-medium">
                Total de la propuesta
              </th>
              <td className="px-3 py-2 text-right">
                <MoneyAmount valor={total} className="font-semibold" />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {typeof errors.precios?.message === "string" ? (
        <p className="text-sm text-peligro">{errors.precios.message}</p>
      ) : null}
    </div>
  );
}
