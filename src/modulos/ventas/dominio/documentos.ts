import type { TonoChip } from "@/components/shared";
import type { CuentaPorCobrar } from "@/modulos/finanzas";
import { redondearCentavos, sumar, TASA_IVA } from "@/nucleo/dinero";
import type { Prng } from "@/nucleo/prng";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  Cotizacion,
  EstadoCotizacion,
  EstadoFactura,
  EstadoPedido,
  EstadoVisibleCotizacion,
  PartidaVenta,
  TotalesDocumento,
} from "./tipos";

/** Tasas de IVA que admite un documento de venta (decisión 17). */
export const TASAS_IVA_DOCUMENTO: readonly number[] = [TASA_IVA, 0.08, 0];

/** Importe bruto de una partida: cantidad por precio, a centavos. */
function brutoDePartida(
  partida: Pick<PartidaVenta, "cantidad" | "precioUnitario">,
): number {
  return redondearCentavos(partida.cantidad * partida.precioUnitario);
}

/** Descuento de una partida: el porcentaje sobre su bruto, a centavos. */
function descuentoDePartida(partida: PartidaVenta): number {
  return redondearCentavos((brutoDePartida(partida) * partida.descuento) / 100);
}

/** Importe neto de una partida: bruto menos su descuento. */
export function importePartida(partida: PartidaVenta): number {
  return redondearCentavos(brutoDePartida(partida) - descuentoDePartida(partida));
}

/**
 * Totales de un documento: subtotal bruto, descuento, IVA sobre el neto y total,
 * con `total = (subtotal − descuento) + iva` ya redondeado.
 */
export function totalesDeDocumento(
  partidas: readonly PartidaVenta[],
  tasaIva: number,
): TotalesDocumento {
  const subtotal = sumar(partidas.map(brutoDePartida));
  const descuento = sumar(partidas.map(descuentoDePartida));
  const neto = redondearCentavos(subtotal - descuento);
  const iva = redondearCentavos(neto * tasaIva);
  return { subtotal, descuento, iva, total: redondearCentavos(neto + iva) };
}

/** Subtotal neto de descuento de un documento: la base del IVA y de la cuenta por cobrar. */
export function subtotalNeto(
  totales: Pick<TotalesDocumento, "subtotal" | "descuento">,
): number {
  return redondearCentavos(totales.subtotal - totales.descuento);
}

/** Semilla numérica estable a partir de un texto (FNV-1a), para derivar un UUID del folio. */
export function semillaDeTexto(texto: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const HEXADECIMAL = "0123456789ABCDEF";

/**
 * UUID ficticio con formato de versión 4: el timbrado es simulado. Determinista
 * sobre el PRNG: la misma semilla da el mismo UUID.
 */
export function uuidDeFactura(prng: Prng): string {
  const digitos = Array.from({ length: 32 }, () => HEXADECIMAL[prng.entero(0, 15)]);
  digitos[12] = "4";
  digitos[16] = HEXADECIMAL[8 + prng.entero(0, 3)];
  const texto = digitos.join("");
  return [
    texto.slice(0, 8),
    texto.slice(8, 12),
    texto.slice(12, 16),
    texto.slice(16, 20),
    texto.slice(20),
  ].join("-");
}

/* ------------------------------------------------------------------ cotizaciones */

export const ETIQUETA_ESTADO_COTIZACION: Record<EstadoVisibleCotizacion, string> = {
  BORRADOR: "Borrador",
  ENVIADA: "Enviada",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
  VENCIDA: "Vencida",
};

export const TONO_ESTADO_COTIZACION: Record<EstadoVisibleCotizacion, TonoChip> = {
  BORRADOR: "morado",
  ENVIADA: "azul",
  ACEPTADA: "verde",
  RECHAZADA: "rojo",
  VENCIDA: "ambar",
};

/** Una cotización enviada cuya vigencia ya pasó se muestra como vencida. */
export function estadoVisibleCotizacion(
  cotizacion: Pick<Cotizacion, "estado" | "vigencia">,
  hoy: FechaISO,
): EstadoVisibleCotizacion {
  return cotizacion.estado === "ENVIADA" && cotizacion.vigencia < hoy
    ? "VENCIDA"
    : cotizacion.estado;
}

const TRANSICIONES_COTIZACION: Record<EstadoCotizacion, readonly EstadoCotizacion[]> = {
  BORRADOR: ["ENVIADA"],
  ENVIADA: ["ACEPTADA", "RECHAZADA"],
  ACEPTADA: [],
  RECHAZADA: [],
};

/** `true` si la cotización puede pasar a `destino`; una vencida no se acepta. */
export function transicionValidaCotizacion(
  cotizacion: Pick<Cotizacion, "estado" | "vigencia">,
  destino: EstadoCotizacion,
  hoy: FechaISO,
): boolean {
  if (destino === "ACEPTADA" && estadoVisibleCotizacion(cotizacion, hoy) === "VENCIDA") {
    return false;
  }
  return TRANSICIONES_COTIZACION[cotizacion.estado].includes(destino);
}

/* ------------------------------------------------------------------ pedidos y facturas */

export const ETIQUETA_ESTADO_PEDIDO: Record<EstadoPedido, string> = {
  ABIERTO: "Abierto",
  FACTURADO: "Facturado",
  CANCELADO: "Cancelado",
};

export const TONO_ESTADO_PEDIDO: Record<EstadoPedido, TonoChip> = {
  ABIERTO: "azul",
  FACTURADO: "verde",
  CANCELADO: "neutro",
};

/** Facturado vuelve a abierto si se cancela su factura (decisión 5). */
const TRANSICIONES_PEDIDO: Record<EstadoPedido, readonly EstadoPedido[]> = {
  ABIERTO: ["FACTURADO", "CANCELADO"],
  FACTURADO: ["ABIERTO"],
  CANCELADO: [],
};

export function transicionValidaPedido(
  origen: EstadoPedido,
  destino: EstadoPedido,
): boolean {
  return TRANSICIONES_PEDIDO[origen].includes(destino);
}

export const ETIQUETA_ESTADO_FACTURA: Record<EstadoFactura, string> = {
  VIGENTE: "Vigente",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_FACTURA: Record<EstadoFactura, TonoChip> = {
  VIGENTE: "verde",
  CANCELADA: "neutro",
};

/**
 * Cuentas por cobrar de facturas de venta, por el id de su factura: una factura
 * localiza su cuenta por `origenId`.
 */
export function cuentasPorFactura<T extends Pick<CuentaPorCobrar, "origen" | "origenId">>(
  cuentas: readonly T[],
): Map<string, T> {
  return new Map(
    cuentas.flatMap((cuenta): [string, T][] =>
      cuenta.origen === "FACTURA_VENTA" && cuenta.origenId !== undefined
        ? [[cuenta.origenId, cuenta]]
        : [],
    ),
  );
}
