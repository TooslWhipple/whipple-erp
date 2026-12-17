import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { ETIQUETA_FORMA_DE_COBRO, type TicketDeCobro } from "@/modulos/finanzas";
import { importePartida, totalesDeDocumento, type PartidaVenta } from "@/modulos/ventas";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import {
  ANCHO_TICKET,
  centrarTexto,
  partirTexto,
  renglonDeTicket,
} from "@/nucleo/texto-de-ticket";
import type { FechaISO } from "@/nucleo/tipos";

import type { VentaDeMostrador } from "./tipos";

/** Lo que el ticket muestra además de la venta: nombres y fechas al momento de imprimir. */
export interface DatosDeTicketDeVenta {
  empresa: string;
  sucursal: string;
  cliente: string;
  cajero: string;
  tasaIva: number;
}

/** Cómo se pagó: el ticket de cobro o, si quedó por cobrar, el vencimiento de su cuenta. */
export type PagoDelTicket =
  | { cobro: Pick<TicketDeCobro, "forma" | "monto" | "recibido" | "cambio"> }
  | { vence: FechaISO };

/**
 * El ticket de la venta para la impresora térmica (decisión 17 del sub-plan
 * 14): partidas, totales y la forma de pago, o el vencimiento si quedó por
 * cobrar. Ninguna línea pasa del ancho.
 */
export function lineasDeTicketDeVenta(
  venta: Pick<VentaDeMostrador, "folio" | "fecha">,
  partidas: readonly PartidaVenta[],
  pago: PagoDelTicket,
  datos: DatosDeTicketDeVenta,
  ancho: number = ANCHO_TICKET,
): string[] {
  const separador = "-".repeat(ancho);
  const totales = totalesDeDocumento(partidas, datos.tasaIva);
  const lineasDePago =
    "cobro" in pago
      ? [
          ...renglonDeTicket(
            ETIQUETA_FORMA_DE_COBRO[pago.cobro.forma],
            formatMoneda(pago.cobro.monto),
            ancho,
          ),
          ...(pago.cobro.recibido === undefined
            ? []
            : renglonDeTicket("Recibido", formatMoneda(pago.cobro.recibido), ancho)),
          ...(pago.cobro.cambio === undefined
            ? []
            : renglonDeTicket("Cambio", formatMoneda(pago.cobro.cambio), ancho)),
        ]
      : partirTexto(`Por cobrar, vence ${formatFecha(pago.vence)}`, ancho);
  return [
    ...partirTexto(datos.empresa, ancho).map((linea) => centrarTexto(linea, ancho)),
    ...partirTexto(datos.sucursal, ancho).map((linea) => centrarTexto(linea, ancho)),
    separador,
    ...renglonDeTicket("Venta", venta.folio, ancho),
    ...renglonDeTicket("Fecha", formatFecha(venta.fecha), ancho),
    ...partirTexto(`Cliente: ${datos.cliente}`, ancho),
    separador,
    ...partidas.flatMap((partida) => [
      ...partirTexto(partida.descripcion, ancho),
      ...renglonDeTicket(
        `${formatNumero(partida.cantidad)} ${ETIQUETA_UNIDAD[partida.unidad]} x ${formatMoneda(partida.precioUnitario)}`,
        formatMoneda(importePartida(partida)),
        ancho,
      ),
    ]),
    separador,
    ...renglonDeTicket("Subtotal", formatMoneda(totales.subtotal), ancho),
    ...(totales.descuento > 0
      ? renglonDeTicket("Descuento", formatMoneda(-totales.descuento), ancho)
      : []),
    ...renglonDeTicket("IVA", formatMoneda(totales.iva), ancho),
    ...renglonDeTicket("Total", formatMoneda(totales.total), ancho),
    separador,
    ...lineasDePago,
    separador,
    ...partirTexto(`Cajero: ${datos.cajero}`, ancho),
    centrarTexto("Gracias por su compra", ancho),
  ];
}
