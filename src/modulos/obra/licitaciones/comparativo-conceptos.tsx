"use client";

import { useState } from "react";
import { ArrowDown } from "lucide-react";

import { MoneyAmount, SegmentedControl, StatusChip } from "@/components/shared";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatNumero } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { rondasConPrecios } from "../dominio/licitacion";
import type { Licitacion } from "../dominio/tipos";
import { comparativoVista, type ProveedorNombrado } from "./agregados";

function Precio({ valor, esMasBajo }: { valor: number; esMasBajo: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-1",
        esMasBajo && "rounded-md bg-exito-sutil px-1.5 font-semibold text-exito",
      )}
    >
      {esMasBajo ? <ArrowDown aria-hidden className="size-3.5" /> : null}
      <MoneyAmount valor={valor} />
      {esMasBajo ? <span className="sr-only">(precio más bajo)</span> : null}
    </span>
  );
}

/** Precio unitario de cada contratista por concepto, con el más bajo resaltado. */
export function ComparativoConceptos({
  licitacion,
  proveedores,
}: {
  licitacion: Licitacion;
  proveedores: readonly ProveedorNombrado[];
}) {
  const rondas = rondasConPrecios(licitacion);
  const [elegida, setElegida] = useState<string | undefined>(undefined);
  const numero = elegida !== undefined ? Number(elegida) : rondas.at(-1);
  const vista = comparativoVista(licitacion, proveedores, numero);

  return (
    <section className="flex flex-col gap-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold tracking-[-0.01em]">
            Comparativo por concepto
          </h2>
          {vista?.abierta ? (
            <StatusChip
              tono="ambar"
              etiqueta={`Ronda ${vista.ronda} · abierta, parcial`}
            />
          ) : null}
        </div>
        {rondas.length > 1 ? (
          <SegmentedControl
            etiqueta="Ronda del comparativo"
            opciones={rondas.map((r) => ({ valor: String(r), etiqueta: `Ronda ${r}` }))}
            valor={String(numero)}
            onChange={setElegida}
          />
        ) : null}
      </header>
      {!vista ? (
        <p className="rounded-lg border border-borde bg-superficie px-4 py-6 text-center text-sm text-texto-secundario">
          Todavía no hay respuestas con precios para comparar.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-borde bg-superficie">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Precio unitario por concepto en la ronda {vista.ronda}
            </caption>
            <thead className="bg-superficie-hundida text-xs text-texto-secundario">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Concepto
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Volumen
                </th>
                {vista.proveedores.map((p) => (
                  <th key={p.id} scope="col" className="px-3 py-2 text-right font-medium">
                    {p.nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vista.filas.map((fila) => (
                <tr key={fila.concepto.id} className="border-t border-borde">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <span className="block font-mono text-xs text-texto-secundario">
                      {fila.concepto.clave}
                    </span>
                    {fila.concepto.descripcion}
                  </th>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                    {formatNumero(fila.concepto.volumen)}{" "}
                    {ETIQUETA_UNIDAD[fila.concepto.unidad]}
                  </td>
                  {fila.precios.map((p) => (
                    <td key={p.proveedorId} className="px-3 py-2 text-right">
                      {p.precio === undefined ? (
                        <span className="text-texto-terciario">—</span>
                      ) : (
                        <Precio valor={p.precio} esMasBajo={p.esMasBajo} />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-borde bg-superficie-hundida">
                <th scope="row" colSpan={2} className="px-3 py-2 text-right font-medium">
                  Total
                </th>
                {vista.totales.map((t) => (
                  <td key={t.proveedorId} className="px-3 py-2 text-right">
                    <Precio valor={t.total} esMasBajo={t.esMasBajo} />
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
