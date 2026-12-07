"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";

import { MoneyAmount, PanelDetalle, StatusChip } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { Dato } from "../comun/piezas";
import {
  ETIQUETA_ESTADO_SOLICITUD,
  TONO_ESTADO_SOLICITUD,
  totalesDeCotizacionSolicitud,
} from "../dominio/solicitudes";
import type {
  CotizacionSolicitud,
  EstadoSolicitud,
  SolicitudCotizacion,
} from "../dominio/tipos";
import { DialogoCotizar } from "./dialogo-cotizar";

/** Inspector de una solicitud: sus partidas y, si sigue vigente sin cotizar, Cotizar. */
export function PanelSolicitud({
  abierto,
  onCerrar,
  solicitud,
  estado,
  cotizacion,
  nombreCliente,
  historial,
}: {
  abierto: boolean;
  onCerrar: () => void;
  solicitud: SolicitudCotizacion | undefined;
  estado: EstadoSolicitud | undefined;
  cotizacion: CotizacionSolicitud | undefined;
  nombreCliente: string | undefined;
  historial: readonly CotizacionSolicitud[];
}) {
  const puedeCotizar = usePermiso("ventas.solicitudes.cotizar");
  const [cotizando, setCotizando] = useState(false);

  if (!solicitud || !estado) {
    return null;
  }

  const cotizable = estado === "URGENTE" || estado === "A_TIEMPO";
  const totales = cotizacion ? totalesDeCotizacionSolicitud(cotizacion) : undefined;

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={`Solicitud ${solicitud.folio}`}
        subtitulo={nombreCliente ?? "Cliente no encontrado"}
        estado={
          <StatusChip
            tono={TONO_ESTADO_SOLICITUD[estado]}
            etiqueta={ETIQUETA_ESTADO_SOLICITUD[estado]}
          />
        }
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl>
                <Dato etiqueta="Recibida">{formatFecha(solicitud.fecha)}</Dato>
                <Dato etiqueta="Vigencia">{formatFecha(solicitud.vigencia)}</Dato>
                <Dato etiqueta="Partidas">{formatNumero(solicitud.partidas.length)}</Dato>
              </dl>
            ),
          },
          {
            titulo: "Partidas",
            contenido: (
              <ol className="divide-y divide-borde">
                {solicitud.partidas.map((partida) => (
                  <li key={partida.numero} className="flex flex-col gap-1 py-2">
                    <span className="flex items-start justify-between gap-2">
                      <span>
                        {partida.numero}. {partida.descripcion}
                      </span>
                      {partida.urgente ? (
                        <StatusChip tono="ambar" etiqueta="Urgente" />
                      ) : null}
                    </span>
                    <span className="text-xs text-texto-secundario tabular-nums">
                      {formatNumero(partida.cantidad)}{" "}
                      {ETIQUETA_UNIDAD[partida.unidad].toLowerCase()} · requerida el{" "}
                      {formatFecha(partida.fechaRequerida)}
                    </span>
                  </li>
                ))}
              </ol>
            ),
          },
          ...(cotizacion && totales
            ? [
                {
                  titulo: "Cotización",
                  contenido: (
                    <dl>
                      <Dato etiqueta="Fecha">{formatFecha(cotizacion.fecha)}</Dato>
                      <Dato etiqueta="Moneda">
                        {cotizacion.moneda === "USD"
                          ? `USD a ${formatNumero(cotizacion.tipoCambio)} por dólar`
                          : "MXN"}
                      </Dato>
                      <Dato etiqueta="Margen">
                        {formatPorcentaje(cotizacion.margen, 0)}
                      </Dato>
                      <Dato etiqueta="Venta MXN">
                        <MoneyAmount valor={totales.subtotal} />
                      </Dato>
                      <Dato etiqueta="Total MXN">
                        <MoneyAmount valor={totales.total} />
                      </Dato>
                      <Dato etiqueta="Ganancia MXN">
                        <MoneyAmount valor={totales.ganancia} />
                      </Dato>
                    </dl>
                  ),
                },
              ]
            : []),
        ]}
        acciones={
          cotizable && puedeCotizar ? (
            <Button onClick={() => setCotizando(true)}>
              <Calculator aria-hidden />
              Cotizar
            </Button>
          ) : undefined
        }
      />
      {cotizable && puedeCotizar ? (
        <DialogoCotizar
          abierto={cotizando}
          onAbiertoChange={setCotizando}
          solicitud={solicitud}
          nombreCliente={nombreCliente}
          historial={historial}
        />
      ) : null}
    </>
  );
}
