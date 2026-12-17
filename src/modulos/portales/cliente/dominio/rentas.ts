import {
  estadoDeCuenta,
  type CuentaPorCobrar,
  type LigaDePago,
} from "@/modulos/finanzas";
import { esRecargo } from "@/modulos/inmuebles";
import { sumar } from "@/nucleo/dinero";
import { mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { FilaDeRenta } from "./tipos";

/*
 * Las rentas y recargos del cliente como filas del portal (decisión 15): solo
 * los campos que ve el cliente, con el estado de la cuenta y la liga de pago
 * más reciente si la hay. El portal no recalcula saldos: los lee de la cuenta.
 */

/** La liga más reciente de cada cuenta. */
function ligaMasReciente(ligas: readonly LigaDePago[]): Map<string, LigaDePago> {
  const porCuenta = new Map<string, LigaDePago>();
  for (const liga of ligas) {
    const actual = porCuenta.get(liga.cuentaId);
    if (!actual || liga.creadoEn > actual.creadoEn) porCuenta.set(liga.cuentaId, liga);
  }
  return porCuenta;
}

/**
 * Una fila por renta o recargo, en el orden recibido (`rentasDeCliente` ya las
 * da de la más reciente a la más antigua). Una cuenta sin vencimiento vence el
 * día en que se emite.
 */
export function filasDeRenta(
  rentas: readonly CuentaPorCobrar[],
  ligas: readonly LigaDePago[],
  hoy: FechaISO,
): FilaDeRenta[] {
  const ligaDe = ligaMasReciente(ligas);
  return rentas.map((cuenta) => {
    const liga = ligaDe.get(cuenta.id);
    return {
      id: cuenta.id,
      folio: cuenta.folio,
      descripcion: cuenta.descripcion,
      fechaEmision: cuenta.fechaEmision,
      fechaVencimiento: cuenta.fechaVencimiento ?? cuenta.fechaEmision,
      total: cuenta.total,
      saldo: cuenta.saldo,
      sucursalId: cuenta.sucursalId,
      esRecargo: esRecargo(cuenta),
      estado: estadoDeCuenta(cuenta, hoy),
      ...(liga ? { liga } : {}),
    };
  });
}

export interface ResumenDeRentas {
  /** Lo emitido este mes en rentas (sin recargos), con IVA. */
  delMes: number;
  /** Lo que falta pagar de todas las rentas y recargos. */
  porPagar: number;
}

/** La renta del mes en curso y lo que el cliente debe hoy de sus rentas y recargos. */
export function resumenDeRentas(
  rentas: readonly FilaDeRenta[],
  hoy: FechaISO,
): ResumenDeRentas {
  const mes = mesDe(hoy);
  return {
    delMes: sumar(
      rentas
        .filter((renta) => !renta.esRecargo && mesDe(renta.fechaEmision) === mes)
        .map((renta) => renta.total),
    ),
    porPagar: sumar(rentas.map((renta) => renta.saldo)),
  };
}
