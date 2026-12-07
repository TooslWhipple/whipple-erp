import { MoneyAmount } from "@/components/shared";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { importePartida } from "../dominio/documentos";
import type { DocumentoVenta } from "../dominio/tipos";

/** Partidas y totales de un documento de venta, para su hoja imprimible. */
export function PartidasDeDocumento({
  documento,
}: {
  documento: Pick<
    DocumentoVenta,
    "partidas" | "subtotal" | "descuento" | "iva" | "total" | "tasaIva"
  >;
}) {
  const conDescuento = documento.partidas.some((p) => p.descuento > 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-borde text-xs text-texto-secundario">
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                #
              </th>
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                Descripción
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Cantidad
              </th>
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                Unidad
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Precio
              </th>
              {conDescuento ? (
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Desc.
                </th>
              ) : null}
              <th scope="col" className="py-2 text-right font-medium">
                Importe
              </th>
            </tr>
          </thead>
          <tbody>
            {documento.partidas.map((partida, i) => (
              <tr key={i} className="border-b border-borde align-top">
                <td className="py-2 pr-3 text-texto-secundario tabular-nums">{i + 1}</td>
                <td className="py-2 pr-3">{partida.descripcion}</td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatNumero(partida.cantidad)}
                </td>
                <td className="py-2 pr-3">{ETIQUETA_UNIDAD[partida.unidad]}</td>
                <td className="py-2 pr-3 text-right">
                  <MoneyAmount valor={partida.precioUnitario} />
                </td>
                {conDescuento ? (
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {partida.descuento > 0
                      ? formatPorcentaje(partida.descuento / 100, 1)
                      : "—"}
                  </td>
                ) : null}
                <td className="py-2 text-right">
                  <MoneyAmount valor={importePartida(partida)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ml-auto grid min-w-64 grid-cols-[1fr_auto] gap-x-8 gap-y-1 text-sm">
        <dt className="text-texto-secundario">Subtotal</dt>
        <dd className="text-right">
          <MoneyAmount valor={documento.subtotal} />
        </dd>
        {documento.descuento > 0 ? (
          <>
            <dt className="text-texto-secundario">Descuento</dt>
            <dd className="text-right">
              <MoneyAmount valor={documento.descuento} />
            </dd>
          </>
        ) : null}
        <dt className="text-texto-secundario">
          IVA {formatPorcentaje(documento.tasaIva, 0)}
        </dt>
        <dd className="text-right">
          <MoneyAmount valor={documento.iva} />
        </dd>
        <dt className="border-t border-borde pt-1 font-medium text-texto">Total</dt>
        <dd className="border-t border-borde pt-1 text-right text-base font-semibold">
          <MoneyAmount valor={documento.total} />
        </dd>
      </dl>
    </div>
  );
}
