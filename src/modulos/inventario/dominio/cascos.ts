import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { MovimientoDeCascos, SentidoCasco, TipoDeCasco } from "./tipos";

/*
 * Control de cascos de batería (decisión 14, diseño propio por validar con
 * Allan): el saldo por devolver de cada cliente y tipo es lo entregado menos lo
 * devuelto, por sucursal; lo más viejo se devuelve primero.
 */

export const TIPOS_DE_CASCO: readonly TipoDeCasco[] = [
  "TIPO_24",
  "TIPO_27",
  "TIPO_42",
  "TIPO_65",
];

export const ETIQUETA_TIPO_CASCO: Readonly<Record<TipoDeCasco, string>> = {
  TIPO_24: "Tipo 24",
  TIPO_27: "Tipo 27",
  TIPO_42: "Tipo 42",
  TIPO_65: "Tipo 65",
};

/** Entrega: el casco sale con una batería nueva; devolución: el cliente lo regresa. */
export const ETIQUETA_SENTIDO_CASCO: Readonly<Record<SentidoCasco, string>> = {
  SALIDA: "Entrega",
  ENTRADA: "Devolución",
};

/** Un saldo de más de estos días ya es viejo: la alerta y el chip en ámbar. */
export const DIAS_SALDO_VIEJO = 30;

type Movimiento = Pick<
  MovimientoDeCascos,
  "sucursalId" | "clienteId" | "tipo" | "sentido" | "cantidad" | "fecha" | "creadoEn"
>;

/** Los movimientos de un cliente y tipo en una sucursal, del más viejo al más nuevo. */
function delSaldo<T extends Movimiento>(
  movimientos: readonly T[],
  sucursalId: string,
  clienteId: string,
  tipo: TipoDeCasco,
): T[] {
  return movimientos
    .filter(
      (m) => m.sucursalId === sucursalId && m.clienteId === clienteId && m.tipo === tipo,
    )
    .sort((a, b) =>
      a.fecha === b.fecha
        ? a.creadoEn.localeCompare(b.creadoEn)
        : a.fecha.localeCompare(b.fecha),
    );
}

/** Cascos que el cliente debe devolver de ese tipo en esa sucursal: salidas menos entradas. */
export function saldoPorDevolver(
  movimientos: readonly Movimiento[],
  sucursalId: string,
  clienteId: string,
  tipo: TipoDeCasco,
): number {
  return delSaldo(movimientos, sucursalId, clienteId, tipo).reduce(
    (saldo, m) => saldo + (m.sentido === "SALIDA" ? m.cantidad : -m.cantidad),
    0,
  );
}

/**
 * Días del casco más viejo que sigue sin devolver, por orden de llegada: las
 * entradas saldan primero las salidas más viejas. `null` sin saldo.
 */
export function antiguedadDelSaldo(
  movimientos: readonly Movimiento[],
  sucursalId: string,
  clienteId: string,
  tipo: TipoDeCasco,
  hoy: FechaISO,
): number | null {
  const propios = delSaldo(movimientos, sucursalId, clienteId, tipo);
  let devueltos = propios
    .filter((m) => m.sentido === "ENTRADA")
    .reduce((suma, m) => suma + m.cantidad, 0);
  for (const salida of propios.filter((m) => m.sentido === "SALIDA")) {
    if (devueltos >= salida.cantidad) {
      devueltos -= salida.cantidad;
      continue;
    }
    return diasEntre(salida.fecha, hoy);
  }
  return null;
}

export interface SaldoDeCascos {
  sucursalId: string;
  clienteId: string;
  tipo: TipoDeCasco;
  saldo: number;
  /** Días del casco más viejo sin devolver. */
  antiguedad: number;
}

/** Los saldos por devolver mayores que cero, por sucursal, cliente y tipo. */
export function saldosDeCascos(
  movimientos: readonly Movimiento[],
  hoy: FechaISO,
): SaldoDeCascos[] {
  const llaves = new Map<
    string,
    Pick<SaldoDeCascos, "sucursalId" | "clienteId" | "tipo">
  >();
  for (const m of movimientos) {
    llaves.set(`${m.sucursalId}|${m.clienteId}|${m.tipo}`, {
      sucursalId: m.sucursalId,
      clienteId: m.clienteId,
      tipo: m.tipo,
    });
  }
  return [...llaves.values()].flatMap(({ sucursalId, clienteId, tipo }) => {
    const saldo = saldoPorDevolver(movimientos, sucursalId, clienteId, tipo);
    const antiguedad = antiguedadDelSaldo(movimientos, sucursalId, clienteId, tipo, hoy);
    return saldo > 0 && antiguedad !== null
      ? [{ sucursalId, clienteId, tipo, saldo, antiguedad }]
      : [];
  });
}

export interface TotalesDeCascos {
  porDevolver: number;
  clientesConSaldo: number;
  /** Días del saldo más viejo; `null` si nadie debe cascos. */
  masAntiguo: number | null;
}

/** Total de cascos por devolver, clientes con saldo y el saldo más viejo. */
export function totalesDeCascos(saldos: readonly SaldoDeCascos[]): TotalesDeCascos {
  return {
    porDevolver: saldos.reduce((suma, s) => suma + s.saldo, 0),
    clientesConSaldo: new Set(saldos.map((s) => s.clienteId)).size,
    masAntiguo: saldos.length === 0 ? null : Math.max(...saldos.map((s) => s.antiguedad)),
  };
}

/**
 * Por qué no se puede registrar el movimiento, o `null`: cantidad entera mayor
 * que cero y, en una entrada, que no rebase lo que el cliente debe de ese tipo
 * en esa sucursal.
 */
export function errorDeMovimientoDeCascos(
  movimientos: readonly Movimiento[],
  nuevo: Pick<
    MovimientoDeCascos,
    "sucursalId" | "clienteId" | "tipo" | "sentido" | "cantidad"
  >,
): string | null {
  if (!Number.isInteger(nuevo.cantidad) || nuevo.cantidad <= 0) {
    return "La cantidad de cascos debe ser un número entero mayor que cero.";
  }
  if (nuevo.sentido === "SALIDA") {
    return null;
  }
  const saldo = saldoPorDevolver(
    movimientos,
    nuevo.sucursalId,
    nuevo.clienteId,
    nuevo.tipo,
  );
  if (nuevo.cantidad > saldo) {
    return saldo === 0
      ? `El cliente no debe cascos ${ETIQUETA_TIPO_CASCO[nuevo.tipo]} en esta sucursal.`
      : `El cliente solo debe ${saldo} cascos ${ETIQUETA_TIPO_CASCO[nuevo.tipo]}: no puede devolver ${nuevo.cantidad}.`;
  }
  return null;
}
