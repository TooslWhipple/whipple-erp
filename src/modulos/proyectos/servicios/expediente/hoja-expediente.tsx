"use client";

import { HojaDocumento } from "@/components/shared";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { Dato } from "../../comun/piezas";
import { pendienteDePartida } from "../dominio/expedientes";
import {
  ETIQUETA_ESTADO_DE_ETAPA,
  ETIQUETA_ETAPA_DE_SERVICIO,
  ETIQUETA_LINEA_DE_SERVICIO,
  ETIQUETA_TIPO_DE_SERVICIO,
  estadoVisibleDeEtapa,
} from "../dominio/servicios";
import type { ServicioContratado } from "../dominio/tipos";

/**
 * Hoja imprimible del expediente (decisión 20): datos del servicio, partidas
 * con su surtido y las seis etapas con su estado y fechas, sin evidencias.
 */
export function HojaExpediente({
  servicio,
  cliente,
  responsable,
  proyecto,
  equipos,
  hoy,
}: {
  servicio: ServicioContratado;
  cliente: string;
  responsable: string;
  proyecto: string | undefined;
  equipos: readonly string[];
  hoy: FechaISO;
}) {
  return (
    <HojaDocumento
      titulo={`Expediente ${servicio.folio}`}
      subtitulo={servicio.nombre}
      meta={[
        { etiqueta: "Folio", valor: servicio.folio },
        { etiqueta: "Impreso", valor: formatFecha(hoy) },
        { etiqueta: "Importe", valor: formatMoneda(servicio.importe) },
      ]}
    >
      <div className="flex flex-col gap-6">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
          <Dato etiqueta="Tipo">{ETIQUETA_TIPO_DE_SERVICIO[servicio.tipo]}</Dato>
          <Dato etiqueta="Línea">{ETIQUETA_LINEA_DE_SERVICIO[servicio.linea]}</Dato>
          <Dato etiqueta="Cliente">{cliente}</Dato>
          <Dato etiqueta="Zona">{servicio.zona}</Dato>
          <Dato etiqueta="Responsable">{responsable}</Dato>
          <Dato etiqueta="Periodo">
            {formatFecha(servicio.inicio)} a {formatFecha(servicio.fin)}
          </Dato>
          {proyecto ? <Dato etiqueta="Proyecto">{proyecto}</Dato> : null}
          <Dato etiqueta="Equipos">{equipos.length > 0 ? equipos.join(", ") : "—"}</Dato>
        </dl>

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Partidas</h2>
          {servicio.partidas.length === 0 ? (
            <p className="text-texto-secundario">El servicio no tiene partidas.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-texto-secundario">
                  <th scope="col" className="pb-2 text-left font-medium">
                    Descripción
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Requerido
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Surtido
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Pendiente
                  </th>
                </tr>
              </thead>
              <tbody>
                {servicio.partidas.map((partida) => (
                  <tr key={partida.id} className="border-t border-borde">
                    <td className="py-1.5 break-words">{partida.descripcion}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatNumero(partida.requerido)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatNumero(partida.surtido)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatNumero(pendienteDePartida(partida))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Etapas</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-texto-secundario">
                <th scope="col" className="pb-2 text-left font-medium">
                  Etapa
                </th>
                <th scope="col" className="pb-2 text-left font-medium">
                  Estado
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Plan
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Real
                </th>
              </tr>
            </thead>
            <tbody>
              {servicio.etapas.map((etapa) => (
                <tr key={etapa.etapa} className="border-t border-borde">
                  <td className="py-1.5">{ETIQUETA_ETAPA_DE_SERVICIO[etapa.etapa]}</td>
                  <td className="py-1.5">
                    {ETIQUETA_ESTADO_DE_ETAPA[estadoVisibleDeEtapa(etapa, hoy)]}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {formatFecha(etapa.fechaPlan)}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {etapa.fechaReal ? formatFecha(etapa.fechaReal) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </HojaDocumento>
  );
}
