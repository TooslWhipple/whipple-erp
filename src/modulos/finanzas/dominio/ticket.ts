import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import { ETIQUETA_FORMA_DE_COBRO, type FormaDeCobro } from "./cobro";

/*
 * Ticket de cobro e impresora Bluetooth simulada (sub-plan 07, decisión 17;
 * diseño propio, por validar con Allan). El folio sale de
 * `siguienteFolio(SERIE_TICKET, existentes, año)`: consecutivo por año.
 * Reimprimir suma una impresión; nunca crea otro ticket.
 */

export const SERIE_TICKET = "TK";

/** Columnas de una impresora térmica de 58 mm. */
export const ANCHO_TICKET = 32;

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

function centrar(texto: string, ancho: number): string {
  const recortado = texto.slice(0, ancho);
  const margen = Math.floor((ancho - recortado.length) / 2);
  return `${" ".repeat(margen)}${recortado}`;
}

/** Etiqueta a la izquierda e importe completo a la derecha; si no cabe, el importe baja. */
function renglon(etiqueta: string, valor: string, ancho: number): string[] {
  const espacio = ancho - valor.length - 1;
  if (espacio < 1) {
    return [...partir(etiqueta, ancho), valor.padStart(ancho)];
  }
  if (etiqueta.length > espacio) {
    return [...partir(etiqueta, ancho), valor.padStart(ancho)];
  }
  return [`${etiqueta}${" ".repeat(ancho - etiqueta.length - valor.length)}${valor}`];
}

/** Parte un texto en líneas del ancho, por palabras; una palabra más larga se corta. */
function partir(texto: string, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    let resto = palabra;
    while (resto.length > ancho) {
      if (actual) {
        lineas.push(actual);
        actual = "";
      }
      lineas.push(resto.slice(0, ancho));
      resto = resto.slice(ancho);
    }
    if (!actual) {
      actual = resto;
    } else if (actual.length + 1 + resto.length <= ancho) {
      actual = `${actual} ${resto}`;
    } else {
      lineas.push(actual);
      actual = resto;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/** El ticket como texto para la impresora térmica: ninguna línea pasa del ancho. */
export function lineasDeTicket(
  ticket: TicketDeCobro,
  datos: DatosDeImpresion,
  ancho: number = ANCHO_TICKET,
): string[] {
  const separador = "-".repeat(ancho);
  return [
    ...partir(datos.empresa, ancho).map((linea) => centrar(linea, ancho)),
    ...partir(datos.sucursal, ancho).map((linea) => centrar(linea, ancho)),
    separador,
    ...renglon("Ticket", ticket.folio, ancho),
    ...renglon("Fecha", formatFecha(ticket.fecha), ancho),
    ...partir(`Cliente: ${datos.cliente}`, ancho),
    ...renglon("Cuenta", datos.folioCuenta, ancho),
    separador,
    ...renglon(ETIQUETA_FORMA_DE_COBRO[ticket.forma], formatMoneda(ticket.monto), ancho),
    ...(ticket.recibido === undefined
      ? []
      : renglon("Recibido", formatMoneda(ticket.recibido), ancho)),
    ...(ticket.cambio === undefined
      ? []
      : renglon("Cambio", formatMoneda(ticket.cambio), ancho)),
    ...(ticket.referencia ? partir(ticket.referencia, ancho) : []),
    ...renglon("Saldo restante", formatMoneda(datos.saldoRestante), ancho),
    separador,
    ...partir(`Cobró: ${datos.cobrador}`, ancho),
    ...(ticket.impresiones > 1 ? [centrar("REIMPRESIÓN", ancho)] : []),
    centrar("Gracias por su pago", ancho),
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
