"use client";

import {
  BotonImprimir,
  HojaDocumento,
  MoneyAmount,
  StatusChip,
} from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { EstadoDeCuentaCliente } from "../dominio/estado-de-cuenta";

/**
 * El estado de cuenta en una hoja imprimible (captura p22-1): saldo actual,
 * vencido, próximo vencimiento y la tabla de cargos y abonos. «PDF» imprime
 * la hoja; el resto de la pantalla no sale en papel.
 */
export function EstadoImprimible({
  cliente,
  rfc,
  estado,
  hoy,
}: {
  cliente: string;
  rfc: string;
  estado: EstadoDeCuentaCliente;
  hoy: FechaISO;
}) {
  return (
    <HojaDocumento
      titulo="Estado de cuenta"
      subtitulo={`${cliente} · ${rfc}`}
      meta={[
        { etiqueta: "Al", valor: formatFecha(hoy) },
        { etiqueta: "Saldo actual", valor: <MoneyAmount valor={estado.saldoActual} /> },
        { etiqueta: "Vencido", valor: <MoneyAmount valor={estado.vencido} /> },
        {
          etiqueta: "Próximo vencimiento",
          valor: estado.proximoVencimiento ? formatFecha(estado.proximoVencimiento) : "—",
        },
      ]}
      pie={
        <div className="flex justify-end">
          <BotonImprimir etiqueta="PDF" />
        </div>
      }
    >
      {estado.movimientos.length === 0 ? (
        <p className="text-texto-secundario">El cliente no tiene movimientos en pesos.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-texto-secundario">
              <th scope="col" className="pb-2 text-left font-medium">
                Fecha
              </th>
              <th scope="col" className="pb-2 text-left font-medium">
                Movimiento
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Cargo
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Abono
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Estatus
              </th>
            </tr>
          </thead>
          <tbody>
            {estado.movimientos.map((movimiento) => (
              <tr
                key={`${movimiento.tipo}-${movimiento.id}`}
                className="border-t border-borde"
              >
                <td className="py-1.5 tabular-nums">{formatFecha(movimiento.fecha)}</td>
                <td className="py-1.5">{movimiento.concepto}</td>
                <td className="py-1.5 text-right">
                  {movimiento.cargo > 0 ? <MoneyAmount valor={movimiento.cargo} /> : null}
                </td>
                <td className="py-1.5 text-right">
                  {movimiento.abono > 0 ? <MoneyAmount valor={movimiento.abono} /> : null}
                </td>
                <td className="py-1.5 text-right">
                  <StatusChip tono={movimiento.tono} etiqueta={movimiento.estatus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {estado.enDolares.length > 0 ? (
        <p className="mt-3 text-xs text-texto-secundario">
          {estado.enDolares.length === 1
            ? "Una cuenta en dólares no se suma a este estado de cuenta."
            : `${estado.enDolares.length} cuentas en dólares no se suman a este estado de cuenta.`}
        </p>
      ) : null}
    </HojaDocumento>
  );
}
