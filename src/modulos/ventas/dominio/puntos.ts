import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import { anioDe } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { Entidad, EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

import type { TipoDeVenta } from "./descuentos";
import type { FacturaVenta } from "./tipos";

/*
 * Programa de puntos (sub-plan 13 del catálogo 88, decisiones 15 a 17), con
 * la regla de FolySoft: los puntos se acumulan por bloques de pesos, viven en
 * lotes por año, se canjean del lote más viejo vigente y vencen el 31 de
 * diciembre del año en que se ganaron.
 */

export type TipoDeMovimientoDePuntos = "ACUMULAR" | "CANJEAR" | "CADUCAR";

/** «Por cada [$ pesosPorBloque] → [puntosPorBloque] puntos» y «1 punto = [$ valorDelPunto]». */
export interface ReglaDePuntos extends Entidad {
  tipoDeVenta: TipoDeVenta;
  pesosPorBloque: number;
  puntosPorBloque: number;
  valorDelPunto: number;
}

export interface MovimientoDePuntos extends EntidadDeSucursal {
  clienteId: string;
  tipo: TipoDeMovimientoDePuntos;
  /** Siempre positivo: el tipo dice si suma o resta. */
  puntos: number;
  anioDeLote: number;
  fecha: FechaISO;
  referencia: string;
  /** Única: evita acumular dos veces la misma venta (`claveDePuntosDeFactura`). */
  clave?: string;
  valorEnPesos?: number;
}

/** Un movimiento sin los campos que pone el repositorio ni la sucursal. */
export type MovimientoDePuntosNuevo = Omit<MovimientoDePuntos, keyof EntidadDeSucursal>;

/** Lo que las reglas de saldo leen de un movimiento. */
type MovimientoDeSaldo = Pick<
  MovimientoDePuntos,
  "clienteId" | "tipo" | "puntos" | "anioDeLote"
>;

export const ETIQUETA_MOVIMIENTO_DE_PUNTOS: Readonly<
  Record<TipoDeMovimientoDePuntos, string>
> = {
  ACUMULAR: "Acumulación",
  CANJEAR: "Canje",
  CADUCAR: "Caducidad",
};

export const TONO_MOVIMIENTO_DE_PUNTOS: Readonly<
  Record<TipoDeMovimientoDePuntos, TonoChip>
> = {
  ACUMULAR: "verde",
  CANJEAR: "azul",
  CADUCAR: "neutro",
};

/** Los lotes vencen el 31 de diciembre del año en que se ganaron. */
export function fechaDeCaducidad(anioDeLote: number): FechaISO {
  return `${anioDeLote}-12-31`;
}

/** Puntos por bloques enteros de pesos, hacia abajo: $199 a $50 por punto da 3. */
export function puntosGanados(
  monto: number,
  regla: Pick<ReglaDePuntos, "pesosPorBloque" | "puntosPorBloque">,
): number {
  if (!(monto > 0) || !(regla.pesosPorBloque > 0)) return 0;
  return Math.floor(monto / regla.pesosPorBloque) * regla.puntosPorBloque;
}

/** Clave única de los puntos de una factura: por pedido, para que reemitir no sume otra vez. */
export function claveDePuntosDeFactura(
  factura: Pick<FacturaVenta, "id" | "pedidoId">,
): string {
  return factura.pedidoId ? `pedido:${factura.pedidoId}` : `factura:${factura.id}`;
}

/** Lo que valen los puntos al canjearlos, en pesos. */
export function valorDeCanje(
  puntos: number,
  regla: Pick<ReglaDePuntos, "valorDelPunto">,
): number {
  return redondearCentavos(puntos * regla.valorDelPunto);
}

export function errorDePesosPorBloque(pesos: number): string | null {
  return Number.isInteger(pesos) && pesos > 0
    ? null
    : "Los pesos por bloque deben ser un número entero mayor que cero.";
}

export function errorDePuntosPorBloque(puntos: number): string | null {
  return Number.isInteger(puntos) && puntos > 0
    ? null
    : "Los puntos por bloque deben ser un número entero mayor que cero.";
}

export function errorDeValorDelPunto(valor: number): string | null {
  return Number.isFinite(valor) && valor > 0
    ? null
    : "El valor del punto debe ser mayor que cero.";
}

/** Por qué no sirve la regla, o `null`: pesos y puntos enteros positivos y un valor mayor que cero. */
export function errorDeReglaDePuntos(
  regla: Pick<ReglaDePuntos, "pesosPorBloque" | "puntosPorBloque" | "valorDelPunto">,
): string | null {
  return (
    errorDePesosPorBloque(regla.pesosPorBloque) ??
    errorDePuntosPorBloque(regla.puntosPorBloque) ??
    errorDeValorDelPunto(regla.valorDelPunto)
  );
}

function signo(tipo: TipoDeMovimientoDePuntos): 1 | -1 {
  return tipo === "ACUMULAR" ? 1 : -1;
}

export interface SaldoDeLote {
  anioDeLote: number;
  saldo: number;
}

/** Saldo de cada lote del cliente: acumulado menos canjeado y caducado, del más viejo al más nuevo. */
export function saldosPorLote(
  movimientos: readonly MovimientoDeSaldo[],
  clienteId: string,
): SaldoDeLote[] {
  const saldos = new Map<number, number>();
  for (const movimiento of movimientos) {
    if (movimiento.clienteId !== clienteId) continue;
    saldos.set(
      movimiento.anioDeLote,
      (saldos.get(movimiento.anioDeLote) ?? 0) +
        signo(movimiento.tipo) * movimiento.puntos,
    );
  }
  return [...saldos]
    .map(([anioDeLote, saldo]) => ({ anioDeLote, saldo }))
    .sort((a, b) => a.anioDeLote - b.anioDeLote);
}

/** Los lotes que aún no vencen: los del año de `hoy` en adelante, con saldo. */
function lotesVigentes(
  movimientos: readonly MovimientoDeSaldo[],
  clienteId: string,
  hoy: FechaISO,
): SaldoDeLote[] {
  const anio = anioDe(hoy);
  return saldosPorLote(movimientos, clienteId).filter(
    (lote) => lote.anioDeLote >= anio && lote.saldo > 0,
  );
}

/**
 * Saldo vigente: solo los lotes que no han vencido. Es también lo que vence el
 * 31/12; no depende de que la tarea de caducidad haya corrido.
 */
export function saldoVigente(
  movimientos: readonly MovimientoDeSaldo[],
  clienteId: string,
  hoy: FechaISO,
): number {
  return lotesVigentes(movimientos, clienteId, hoy).reduce((t, l) => t + l.saldo, 0);
}

/** Por qué no se pueden canjear esos puntos, o `null`: entero, mayor que cero y hasta el saldo. */
export function errorDeCanje(puntos: number, saldo: number): string | null {
  if (!Number.isInteger(puntos) || puntos <= 0) {
    return "Los puntos a canjear deben ser un número entero mayor que cero.";
  }
  if (puntos > saldo) {
    return `El cliente solo tiene ${formatCantidad(saldo, "punto vigente", "puntos vigentes")}.`;
  }
  return null;
}

/** Cuántos puntos se toman de cada lote vigente, del más viejo al más nuevo (FIFO). */
export function repartirCanje(
  movimientos: readonly MovimientoDeSaldo[],
  clienteId: string,
  puntos: number,
  hoy: FechaISO,
): SaldoDeLote[] {
  const reparto: SaldoDeLote[] = [];
  let resta = puntos;
  for (const lote of lotesVigentes(movimientos, clienteId, hoy)) {
    if (resta <= 0) break;
    const toma = Math.min(resta, lote.saldo);
    reparto.push({ anioDeLote: lote.anioDeLote, saldo: toma });
    resta -= toma;
  }
  return reparto;
}

/**
 * Los `CADUCAR` que faltan: uno por cliente y lote de un año anterior al de
 * `hoy` que aún tenga saldo, fechado el 31/12 de su año. Con el `CADUCAR` ya
 * escrito el lote queda en cero y no propone otro.
 */
export function movimientosDeCaducidad(
  movimientos: readonly MovimientoDeSaldo[],
  hoy: FechaISO,
): MovimientoDePuntosNuevo[] {
  const anio = anioDe(hoy);
  const clientes = [...new Set(movimientos.map((m) => m.clienteId))].sort();
  return clientes.flatMap((clienteId) =>
    saldosPorLote(movimientos, clienteId)
      .filter((lote) => lote.anioDeLote < anio && lote.saldo > 0)
      .map((lote): MovimientoDePuntosNuevo => ({
        clienteId,
        tipo: "CADUCAR",
        puntos: lote.saldo,
        anioDeLote: lote.anioDeLote,
        fecha: fechaDeCaducidad(lote.anioDeLote),
        referencia: `Caducidad del lote ${lote.anioDeLote}`,
      })),
  );
}
