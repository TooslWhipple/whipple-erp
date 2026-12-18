import { BotonImprimir, HojaDocumento, MoneyAmount } from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";

import { corteDeTrimestre } from "../dominio/posicion";
import type { EstadoDeCuentaTrimestral } from "../dominio/tipos";

interface Linea {
  etiqueta: string;
  valor: number;
  /** Resalta el valor final. */
  total?: boolean;
}

/** El estado de cuenta trimestral de un inversionista en un fondo (decisión 5). */
export function HojaDelEstadoDeCuenta({
  inversionista,
  fondo,
  trimestre,
  estado,
}: {
  inversionista: string;
  fondo: string;
  trimestre: string;
  estado: EstadoDeCuentaTrimestral;
}) {
  const lineas: readonly Linea[] = [
    { etiqueta: "Valor inicial", valor: estado.valorInicial },
    { etiqueta: "Aportaciones del trimestre", valor: estado.aportaciones },
    { etiqueta: "Distribuciones del trimestre", valor: estado.distribuciones },
    { etiqueta: "Plusvalía", valor: estado.plusvalia },
    { etiqueta: "Valor final", valor: estado.valorFinal, total: true },
  ];
  return (
    <HojaDocumento
      titulo="Estado de cuenta trimestral"
      subtitulo={inversionista}
      meta={[
        { etiqueta: "Fondo", valor: fondo },
        { etiqueta: "Trimestre", valor: trimestre },
        { etiqueta: "Corte", valor: formatFecha(corteDeTrimestre(trimestre)) },
      ]}
      pie={
        <div className="flex justify-end">
          <BotonImprimir etiqueta="Imprimir estado de cuenta" />
        </div>
      }
    >
      <table className="w-full text-sm">
        <tbody>
          {lineas.map((linea) => (
            <tr
              key={linea.etiqueta}
              className={
                linea.total
                  ? "border-t border-borde font-semibold"
                  : "border-t border-borde"
              }
            >
              <th scope="row" className="py-2 text-left font-medium">
                {linea.etiqueta}
              </th>
              <td className="py-2 text-right">
                <MoneyAmount valor={linea.valor} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </HojaDocumento>
  );
}
