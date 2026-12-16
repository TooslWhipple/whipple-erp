import type { FechaISO } from "@/nucleo/tipos";

import {
  DIAS_SALDO_VIEJO,
  saldosDeCascos,
  totalesDeCascos,
  type SaldoDeCascos,
  type TotalesDeCascos,
} from "../dominio/cascos";
import type { MovimientoDeCascos, TipoDeCasco } from "../dominio/tipos";

/*
 * Cálculos de Control de cascos (decisión 14, diseño propio por validar con
 * Allan): el saldo por devolver de cada cliente y tipo con su antigüedad, las
 * tarjetas, el filtro por tipo y el historial de un cliente.
 */

export const TODOS_LOS_TIPOS = "TODOS";
export type FiltroTipoCasco = TipoDeCasco | typeof TODOS_LOS_TIPOS;

export interface FilaCascos extends SaldoDeCascos {
  /** `<sucursal>|<cliente>|<tipo>`. */
  clave: string;
  cliente: string;
  /** Más de 30 días sin devolver: chip en ámbar. */
  viejo: boolean;
}

/** Saldos por devolver de los movimientos visibles, del más viejo al más nuevo. */
export function filasDeCascos(
  movimientos: readonly MovimientoDeCascos[],
  hoy: FechaISO,
  clientes: ReadonlyMap<string, string>,
): FilaCascos[] {
  return saldosDeCascos(movimientos, hoy)
    .map((saldo) => ({
      ...saldo,
      clave: `${saldo.sucursalId}|${saldo.clienteId}|${saldo.tipo}`,
      cliente: clientes.get(saldo.clienteId) ?? saldo.clienteId,
      viejo: saldo.antiguedad > DIAS_SALDO_VIEJO,
    }))
    .sort((a, b) => b.antiguedad - a.antiguedad || a.cliente.localeCompare(b.cliente));
}

export function filtrarPorTipo(
  filas: readonly FilaCascos[],
  tipo: FiltroTipoCasco,
): FilaCascos[] {
  return tipo === TODOS_LOS_TIPOS ? [...filas] : filas.filter((f) => f.tipo === tipo);
}

/** Cascos por devolver, clientes con saldo y el saldo más viejo de las filas. */
export function tarjetasDeCascos(filas: readonly FilaCascos[]): TotalesDeCascos {
  return totalesDeCascos(filas);
}

/** Los movimientos de un cliente, del más reciente al más viejo. */
export function historialDeCliente(
  movimientos: readonly MovimientoDeCascos[],
  clienteId: string,
): MovimientoDeCascos[] {
  return movimientos
    .filter((m) => m.clienteId === clienteId)
    .sort((a, b) =>
      a.fecha === b.fecha
        ? b.creadoEn.localeCompare(a.creadoEn)
        : b.fecha.localeCompare(a.fecha),
    );
}
