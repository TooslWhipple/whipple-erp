"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, ReceiptText } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { Dato, SinDato } from "../comun/piezas";
import {
  MENSAJE_SUCURSAL_DEL_PEDIDO,
  cancelarPedido,
  emitirFactura,
} from "../datos/servicios";
import {
  ETIQUETA_ESTADO_PEDIDO,
  TONO_ESTADO_PEDIDO,
  importePartida,
} from "../dominio/documentos";
import { diasAbierto } from "../dominio/reportes";
import type { Pedido } from "../dominio/tipos";

/** Inspector de un pedido: datos, partidas, y emitir su factura o cancelarlo. */
export function PanelPedido({
  abierto,
  onCerrar,
  pedido,
  hoy,
  nombreCliente,
  nombreVendedor,
  folioCotizacion,
}: {
  abierto: boolean;
  onCerrar: () => void;
  pedido: Pedido | undefined;
  hoy: FechaISO;
  nombreCliente: string | undefined;
  nombreVendedor: string | undefined;
  folioCotizacion: string | undefined;
}) {
  const { sucursalActivaId } = useSesion();
  const puedeEmitir = usePermiso("ventas.facturas.emitir");
  const puedeCancelar = usePermiso("ventas.pedidos.cancelar");
  const [confirmando, setConfirmando] = useState<"emitir" | "cancelar" | null>(null);

  const emitir = useMutacion({
    ejecutar: (id: string) => emitirFactura(id),
    exito: ({ factura }) =>
      `Factura ${factura.folio} emitida. Se creó su cuenta por cobrar con el mismo folio.`,
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarPedido(id),
    exito: (salida) => `Pedido ${salida.folio} cancelado.`,
  });

  if (!pedido) {
    return null;
  }

  const abiertoParaFacturar = pedido.estado === "ABIERTO";
  const otraSucursal = sucursalActivaId !== pedido.sucursalId;
  const dias = diasAbierto(pedido, hoy);

  const acciones =
    abiertoParaFacturar && (puedeEmitir || puedeCancelar) ? (
      <>
        {puedeCancelar ? (
          <Button variant="destructive" onClick={() => setConfirmando("cancelar")}>
            <Ban aria-hidden />
            Cancelar pedido
          </Button>
        ) : null}
        {puedeEmitir ? (
          <Button onClick={() => setConfirmando("emitir")}>
            <ReceiptText aria-hidden />
            Emitir factura
          </Button>
        ) : null}
      </>
    ) : undefined;

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={`Pedido ${pedido.folio}`}
        subtitulo={nombreCliente ?? "Cliente no encontrado"}
        estado={
          <StatusChip
            tono={TONO_ESTADO_PEDIDO[pedido.estado]}
            etiqueta={ETIQUETA_ESTADO_PEDIDO[pedido.estado]}
          />
        }
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl>
                <Dato etiqueta="Vendedor">{nombreVendedor ?? <SinDato />}</Dato>
                <Dato etiqueta="Fecha">{formatFecha(pedido.fecha)}</Dato>
                <Dato etiqueta="Entrega">
                  {pedido.fechaEntrega ? formatFecha(pedido.fechaEntrega) : <SinDato />}
                </Dato>
                <Dato etiqueta="Referencia">
                  {pedido.referenciaCliente ? (
                    <span className="font-mono">{pedido.referenciaCliente}</span>
                  ) : (
                    <SinDato />
                  )}
                </Dato>
                {folioCotizacion ? (
                  <Dato etiqueta="Cotización">
                    <Link
                      href={`/ventas/cotizaciones/${pedido.cotizacionId}`}
                      className="font-mono text-marca underline-offset-2 hover:underline"
                    >
                      {folioCotizacion}
                    </Link>
                  </Dato>
                ) : null}
                {dias !== null ? (
                  <Dato etiqueta="Días abierto">
                    <span className="tabular-nums">{formatNumero(dias)}</span>
                  </Dato>
                ) : null}
                {pedido.facturaId ? (
                  <Dato etiqueta="Factura">
                    <Link
                      href={`/ventas/facturas/${pedido.facturaId}`}
                      className="text-marca underline-offset-2 hover:underline"
                    >
                      Ver factura
                    </Link>
                  </Dato>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: "Partidas",
            contenido: (
              <ul className="divide-y divide-borde">
                {pedido.partidas.map((partida, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate">{partida.descripcion}</span>
                      <span className="text-xs text-texto-secundario tabular-nums">
                        {formatNumero(partida.cantidad)}{" "}
                        {ETIQUETA_UNIDAD[partida.unidad].toLowerCase()}
                        {partida.descuento > 0
                          ? ` · ${formatPorcentaje(partida.descuento / 100, 1)} de descuento`
                          : ""}
                      </span>
                    </span>
                    <MoneyAmount valor={importePartida(partida)} />
                  </li>
                ))}
              </ul>
            ),
          },
          {
            titulo: "Importes",
            contenido: (
              <dl>
                <Dato etiqueta="Subtotal">
                  <MoneyAmount valor={pedido.subtotal} />
                </Dato>
                {pedido.descuento > 0 ? (
                  <Dato etiqueta="Descuento">
                    <MoneyAmount valor={pedido.descuento} />
                  </Dato>
                ) : null}
                <Dato etiqueta="IVA">
                  <MoneyAmount valor={pedido.iva} />
                </Dato>
                <Dato etiqueta="Total">
                  <MoneyAmount valor={pedido.total} className="font-semibold" />
                </Dato>
              </dl>
            ),
          },
          ...(abiertoParaFacturar && puedeEmitir && otraSucursal
            ? [
                {
                  titulo: "Para facturar",
                  contenido: (
                    <p className="text-atencion">{MENSAJE_SUCURSAL_DEL_PEDIDO}</p>
                  ),
                },
              ]
            : []),
        ]}
        acciones={acciones}
      />
      <DialogoConfirmar
        abierto={confirmando === "emitir"}
        onAbiertoChange={(abrir) => setConfirmando(abrir ? "emitir" : null)}
        titulo={`¿Emitir la factura del pedido ${pedido.folio}?`}
        descripcion="Se timbra una factura simulada de la serie A y se crea su cuenta por cobrar con el mismo folio y total. El pedido quedará facturado."
        textoConfirmar="Emitir factura"
        onConfirmar={async () => {
          const resultado = await emitir.ejecutar(pedido.id);
          if (resultado.ok) {
            setConfirmando(null);
          }
        }}
      />
      <DialogoConfirmar
        abierto={confirmando === "cancelar"}
        onAbiertoChange={(abrir) => setConfirmando(abrir ? "cancelar" : null)}
        destructivo
        titulo={`¿Cancelar el pedido ${pedido.folio}?`}
        descripcion="Ya no se podrá facturar. Si venía de una cotización, esa cotización podrá dar un pedido nuevo."
        textoConfirmar="Cancelar pedido"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(pedido.id);
          if (resultado.ok) {
            setConfirmando(null);
          }
        }}
      />
    </>
  );
}
