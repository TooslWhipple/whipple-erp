import { formatFecha, formatMoneda } from "@/nucleo/formato";
import {
  ANCHO_TICKET,
  centrarTexto,
  partirTexto,
  renglonDeTicket,
} from "@/nucleo/texto-de-ticket";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import { ETIQUETA_FORMA_DE_COBRO, type FormaDeCobro } from "./cobro";

/*
 * Ticket de cobro e impresora Bluetooth simulada (sub-plan 07, decisión 17;
 * diseño propio, por validar con Allan). El folio sale de
 * `siguienteFolio(SERIE_TICKET, existentes, año)`: consecutivo por año.
 * Reimprimir suma una impresión; nunca crea otro ticket.
 */

export const SERIE_TICKET = "TK";

export { ANCHO_TICKET };

export interface TicketDeCobro extends EntidadDeSucursal {
  folio: string;
  pagoId: string;
  cuentaId: string;
  clienteId: string;
  forma: FormaDeCobro;
  monto: number;
  fecha: FechaISO;
  emitidoEn: MomentoISO;
  cobradoPor: string;
  /** Efectivo: lo recibido y el cambio. */
  recibido?: number;
  cambio?: number;
  referencia?: string;
  impresiones: number;
}

/** Lo que el ticket muestra además de lo guardado: nombres al momento de imprimir. */
export interface DatosDeImpresion {
  empresa: string;
  sucursal: string;
  cliente: string;
  folioCuenta: string;
  cobrador: string;
  saldoRestante: number;
}

/** El ticket como texto para la impresora térmica: ninguna línea pasa del ancho. */
export function lineasDeTicket(
  ticket: TicketDeCobro,
  datos: DatosDeImpresion,
  ancho: number = ANCHO_TICKET,
): string[] {
  const separador = "-".repeat(ancho);
  return [
    ...partirTexto(datos.empresa, ancho).map((linea) => centrarTexto(linea, ancho)),
    ...partirTexto(datos.sucursal, ancho).map((linea) => centrarTexto(linea, ancho)),
    separador,
    ...renglonDeTicket("Ticket", ticket.folio, ancho),
    ...renglonDeTicket("Fecha", formatFecha(ticket.fecha), ancho),
    ...partirTexto(`Cliente: ${datos.cliente}`, ancho),
    ...renglonDeTicket("Cuenta", datos.folioCuenta, ancho),
    separador,
    ...renglonDeTicket(
      ETIQUETA_FORMA_DE_COBRO[ticket.forma],
      formatMoneda(ticket.monto),
      ancho,
    ),
    ...(ticket.recibido === undefined
      ? []
      : renglonDeTicket("Recibido", formatMoneda(ticket.recibido), ancho)),
    ...(ticket.cambio === undefined
      ? []
      : renglonDeTicket("Cambio", formatMoneda(ticket.cambio), ancho)),
    ...(ticket.referencia ? partirTexto(ticket.referencia, ancho) : []),
    ...renglonDeTicket("Saldo restante", formatMoneda(datos.saldoRestante), ancho),
    separador,
    ...partirTexto(`Cobró: ${datos.cobrador}`, ancho),
    ...(ticket.impresiones > 1 ? [centrarTexto("REIMPRESIÓN", ancho)] : []),
    centrarTexto("Gracias por su pago", ancho),
  ];
}

/* ------------------------------------------------------------ impresora */

export type EstadoImpresora = "DESCONECTADA" | "EMPAREJADA" | "IMPRIMIENDO" | "ERROR";

export type EventoImpresora =
  "EMPAREJAR" | "IMPRIMIR" | "TERMINAR" | "FALLAR" | "REINTENTAR" | "DESCONECTAR";

export const ETIQUETA_ESTADO_IMPRESORA: Record<EstadoImpresora, string> = {
  DESCONECTADA: "Desconectada",
  EMPAREJADA: "Emparejada",
  IMPRIMIENDO: "Imprimiendo",
  ERROR: "Error de impresión",
};

const TRANSICIONES: Record<
  EstadoImpresora,
  Partial<Record<EventoImpresora, EstadoImpresora>>
> = {
  DESCONECTADA: { EMPAREJAR: "EMPAREJADA" },
  EMPAREJADA: { IMPRIMIR: "IMPRIMIENDO", DESCONECTAR: "DESCONECTADA" },
  IMPRIMIENDO: { TERMINAR: "EMPAREJADA", FALLAR: "ERROR" },
  ERROR: { REINTENTAR: "IMPRIMIENDO", DESCONECTAR: "DESCONECTADA" },
};

/** El estado al que lleva el evento, o `undefined` si no está permitido. */
export function transicionImpresora(
  estado: EstadoImpresora,
  evento: EventoImpresora,
): EstadoImpresora | undefined {
  return TRANSICIONES[estado][evento];
}

const EVENTOS: readonly EventoImpresora[] = [
  "EMPAREJAR",
  "IMPRIMIR",
  "TERMINAR",
  "FALLAR",
  "REINTENTAR",
  "DESCONECTAR",
];

export function eventosPermitidos(estado: EstadoImpresora): EventoImpresora[] {
  return EVENTOS.filter((evento) => transicionImpresora(estado, evento) !== undefined);
}
