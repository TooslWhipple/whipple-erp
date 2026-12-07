import { sumar } from "@/nucleo/dinero";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import type { FechaISO, Moneda } from "@/nucleo/tipos";

import type { MetodoPago, Pago } from "../dominio/tipos";

export type FiltroTipoPago = "TODOS" | Pago["tipo"];

export interface FiltrosPagos {
  tipo: FiltroTipoPago;
  metodo?: MetodoPago;
  desde: FechaISO;
  hasta: FechaISO;
}

/** Lo que las funciones de esta pantalla necesitan de un pago: su moneda sale de su cuenta. */
export type PagoConMoneda = Pick<Pago, "tipo" | "monto" | "fecha" | "metodo"> & {
  moneda: Moneda;
};

export function filtrarPagos<T extends PagoConMoneda>(
  pagos: readonly T[],
  filtros: FiltrosPagos,
): T[] {
  return pagos.filter(
    (pago) =>
      (filtros.tipo === "TODOS" || pago.tipo === filtros.tipo) &&
      (filtros.metodo === undefined || pago.metodo === filtros.metodo) &&
      pago.fecha >= filtros.desde &&
      pago.fecha <= filtros.hasta,
  );
}

export interface KpisPagos {
  cobrado: number;
  pagado: number;
  /** Cobrado menos pagado. */
  flujoNeto: number;
  movimientos: number;
  /** Movimientos en otra moneda, que no se suman. */
  fueraDeMoneda: number;
}

/** Indicadores del periodo: solo importes en MXN; los movimientos cuentan todos. */
export function kpisPagos(pagos: readonly PagoConMoneda[]): KpisPagos {
  const enPesos = pagos.filter((pago) => pago.moneda === "MXN");
  const cobrado = sumar(enPesos.filter((p) => p.tipo === "COBRO").map((p) => p.monto));
  const pagado = sumar(enPesos.filter((p) => p.tipo === "PAGO").map((p) => p.monto));
  return {
    cobrado,
    pagado,
    flujoNeto: sumar([cobrado, -pagado]),
    movimientos: pagos.length,
    fueraDeMoneda: pagos.length - enPesos.length,
  };
}

export interface FlujoSemanal {
  /** Lunes de la semana. */
  semana: FechaISO;
  cobrado: number;
  pagado: number;
  neto: number;
}

/**
 * Cobrado contra pagado por semana (de lunes a domingo) del periodo, en MXN.
 * Trae todas las semanas del periodo, aunque no tengan movimientos.
 */
export function flujoPorSemana(
  pagos: readonly PagoConMoneda[],
  desde: FechaISO,
  hasta: FechaISO,
): FlujoSemanal[] {
  const semanas: FlujoSemanal[] = [];
  for (
    let semana = lunesDeSemana(desde);
    semana <= hasta;
    semana = sumarDias(semana, 7)
  ) {
    const fin = sumarDias(semana, 6);
    const deLaSemana = pagos.filter(
      (pago) =>
        pago.moneda === "MXN" &&
        pago.fecha >= semana &&
        pago.fecha <= fin &&
        pago.fecha >= desde &&
        pago.fecha <= hasta,
    );
    const cobrado = sumar(
      deLaSemana.filter((p) => p.tipo === "COBRO").map((p) => p.monto),
    );
    const pagado = sumar(deLaSemana.filter((p) => p.tipo === "PAGO").map((p) => p.monto));
    semanas.push({ semana, cobrado, pagado, neto: sumar([cobrado, -pagado]) });
  }
  return semanas;
}
