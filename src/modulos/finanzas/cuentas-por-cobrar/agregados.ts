import type { FechaISO } from "@/nucleo/tipos";

import {
  conteoPorEstado,
  filtrarCuentasBase,
  filtrarPorDatos,
  type FiltroEstado,
  type FiltrosCuenta,
} from "../comun/filtros";
import type { CuentaPorCobrar, Pago, Seguimiento } from "../dominio/tipos";

const clienteDe = (cuenta: CuentaPorCobrar) => cuenta.clienteId;

/** Cuentas que pasan los filtros: estado derivado, cliente, proyecto, categoría y fechas. */
export function filtrarCuentas(
  cuentas: readonly CuentaPorCobrar[],
  filtros: FiltrosCuenta,
  hoy: FechaISO,
): CuentaPorCobrar[] {
  return filtrarCuentasBase(cuentas, filtros, clienteDe, hoy);
}

/** Conteo de las pestañas de estado con los demás filtros aplicados. */
export function conteoPestanas(
  cuentas: readonly CuentaPorCobrar[],
  filtros: FiltrosCuenta,
  hoy: FechaISO,
): Record<FiltroEstado, number> {
  return conteoPorEstado(filtrarPorDatos(cuentas, filtros, clienteDe), hoy);
}

export interface EventoCuenta {
  id: string;
  fecha: FechaISO;
  tipo: "EMISION" | "COBRO" | "SEGUIMIENTO";
  pago?: Pago;
  seguimiento?: Seguimiento;
}

/** Historia de la cuenta, de lo más antiguo a lo más reciente: emisión, cobros y seguimientos. */
export function historialDeCuenta(
  cuenta: CuentaPorCobrar,
  pagos: readonly Pago[],
  seguimientos: readonly Seguimiento[],
): EventoCuenta[] {
  const eventos: EventoCuenta[] = [
    { id: `emision-${cuenta.id}`, fecha: cuenta.fechaEmision, tipo: "EMISION" },
    ...pagos
      .filter((pago) => pago.cuentaId === cuenta.id && pago.tipo === "COBRO")
      .map((pago): EventoCuenta => ({
        id: pago.id,
        fecha: pago.fecha,
        tipo: "COBRO",
        pago,
      })),
    ...seguimientos
      .filter((seguimiento) => seguimiento.cuentaId === cuenta.id)
      .map((seguimiento): EventoCuenta => ({
        id: seguimiento.id,
        fecha: seguimiento.creadoEn.slice(0, 10),
        tipo: "SEGUIMIENTO",
        seguimiento,
      })),
  ];
  return eventos.sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) ||
      (a.tipo === "EMISION" ? -1 : b.tipo === "EMISION" ? 1 : a.id.localeCompare(b.id)),
  );
}
