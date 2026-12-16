import {
  terceroDeCuenta,
  type CuentaPorCobrar,
  type CuentaPorPagar,
  type MovimientoBancario,
  type Pago,
} from "@/modulos/finanzas";
import { mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { OrigenTipoPoliza, Poliza } from "./tipos";

/*
 * Estatus por operación del mes en curso (decisión 6 del sub-plan 09 del
 * catálogo 88): por cada venta, cobro, compra y pago, si está registrada, si
 * tiene póliza (generada, por confirmar o pendiente) y, en cobros y pagos, si
 * su movimiento bancario está conciliado. Solo un mes: los sembrados traen
 * pólizas resumen sin ligas por operación.
 */

export type TipoOperacion = "VENTA" | "COBRO" | "COMPRA" | "PAGO";

export type EstatusPolizaOperacion =
  "GENERADA" | "POR_CONFIRMAR" | "PENDIENTE" | "FUERA_DE_MONEDA";

export const ETIQUETA_TIPO_OPERACION: Record<TipoOperacion, string> = {
  VENTA: "Venta",
  COBRO: "Cobro",
  COMPRA: "Compra",
  PAGO: "Pago",
};

export const ETIQUETA_ESTATUS_POLIZA: Record<EstatusPolizaOperacion, string> = {
  GENERADA: "Póliza generada",
  POR_CONFIRMAR: "Por confirmar",
  PENDIENTE: "Sin póliza",
  FUERA_DE_MONEDA: "En dólares",
};

export interface OperacionContable {
  /** "TIPO_DE_ORIGEN:id": único por operación. */
  id: string;
  tipo: TipoOperacion;
  origenTipo: OrigenTipoPoliza;
  origenId: string;
  sucursalId: string;
  /** Folio de la cuenta (en cobros y pagos, el de la cuenta que salda). */
  folio: string;
  /** Cliente o proveedor. */
  terceroId: string;
  fecha: FechaISO;
  importe: number;
  /** La cuenta salió de un CFDI del Buzón SAT. */
  deCfdi: boolean;
  polizaId?: string;
  polizaFolio?: string;
  estatus: EstatusPolizaOperacion;
  /** Solo cobros y pagos: su movimiento bancario está conciliado. */
  conciliado: boolean;
}

export interface ResumenDeEstatus {
  operaciones: number;
  generadas: number;
  porConfirmar: number;
  pendientes: number;
  fueraDeMoneda: number;
  conciliadas: number;
}

/** La póliza no cancelada de una operación; si hubiera varias, gana la aplicada. */
function polizasPorOperacion(polizas: readonly Poliza[]): Map<string, Poliza> {
  const porOperacion = new Map<string, Poliza>();
  for (const poliza of polizas) {
    if (poliza.estado === "CANCELADA" || !poliza.origenTipo || !poliza.origenId) continue;
    const clave = `${poliza.origenTipo}:${poliza.origenId}`;
    const actual = porOperacion.get(clave);
    if (!actual || (actual.estado !== "APLICADA" && poliza.estado === "APLICADA")) {
      porOperacion.set(clave, poliza);
    }
  }
  return porOperacion;
}

/**
 * Las operaciones del mes ("AAAA-MM"): cuentas emitidas en el mes y no
 * canceladas, y cobros y pagos del mes de cuentas no canceladas, de la más
 * reciente a la más antigua. Una póliza cancelada no cuenta como póliza.
 */
export function estatusDeOperaciones(
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  pagos: readonly Pago[],
  movimientos: readonly MovimientoBancario[],
  polizas: readonly Poliza[],
  mes: string,
): OperacionContable[] {
  const porOperacion = polizasPorOperacion(polizas);
  const conciliados = new Set(
    movimientos.flatMap((movimiento) =>
      movimiento.conciliado && movimiento.pagoId ? [movimiento.pagoId] : [],
    ),
  );
  const armar = (
    base: Omit<OperacionContable, "id" | "polizaId" | "polizaFolio" | "estatus">,
    moneda: string,
  ): OperacionContable => {
    const id = `${base.origenTipo}:${base.origenId}`;
    const poliza = porOperacion.get(id);
    const estatus: EstatusPolizaOperacion =
      moneda !== "MXN"
        ? "FUERA_DE_MONEDA"
        : poliza === undefined
          ? "PENDIENTE"
          : poliza.estado === "APLICADA"
            ? "GENERADA"
            : "POR_CONFIRMAR";
    return {
      ...base,
      id,
      ...(poliza ? { polizaId: poliza.id, polizaFolio: poliza.folio } : {}),
      estatus,
    };
  };

  const operaciones: OperacionContable[] = [];
  const delMes = (fecha: FechaISO) => mesDe(fecha) === mes;
  const cuentas: readonly (readonly [
    CuentaPorCobrar | CuentaPorPagar,
    "VENTA" | "COMPRA",
  ])[] = [
    ...cuentasPorCobrar.map((cuenta) => [cuenta, "VENTA"] as const),
    ...cuentasPorPagar.map((cuenta) => [cuenta, "COMPRA"] as const),
  ];
  for (const [cuenta, tipo] of cuentas) {
    if (cuenta.cancelada || !delMes(cuenta.fechaEmision)) continue;
    operaciones.push(
      armar(
        {
          tipo,
          origenTipo: tipo === "VENTA" ? "CXC" : "CXP",
          origenId: cuenta.id,
          sucursalId: cuenta.sucursalId,
          folio: cuenta.folio,
          terceroId: terceroDeCuenta(cuenta),
          fecha: cuenta.fechaEmision,
          importe: cuenta.total,
          deCfdi: cuenta.origen === "BUZON_SAT",
          conciliado: false,
        },
        cuenta.moneda,
      ),
    );
  }

  const porCobrar = new Map(cuentasPorCobrar.map((cuenta) => [cuenta.id, cuenta]));
  const porPagar = new Map(cuentasPorPagar.map((cuenta) => [cuenta.id, cuenta]));
  for (const pago of pagos) {
    if (!delMes(pago.fecha)) continue;
    const esCobro = pago.tipo === "COBRO";
    const cuenta = esCobro ? porCobrar.get(pago.cuentaId) : porPagar.get(pago.cuentaId);
    if (!cuenta || cuenta.cancelada) continue;
    operaciones.push(
      armar(
        {
          tipo: esCobro ? "COBRO" : "PAGO",
          origenTipo: esCobro ? "COBRO" : "PAGO",
          origenId: pago.id,
          sucursalId: pago.sucursalId,
          folio: cuenta.folio,
          terceroId: terceroDeCuenta(cuenta),
          fecha: pago.fecha,
          importe: pago.monto,
          deCfdi: false,
          conciliado: conciliados.has(pago.id),
        },
        cuenta.moneda,
      ),
    );
  }

  return operaciones.sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || a.folio.localeCompare(b.folio),
  );
}

/** Conteos por estatus; conciliadas son solo cobros y pagos. */
export function resumenDeEstatus(
  operaciones: readonly OperacionContable[],
): ResumenDeEstatus {
  const contar = (filtro: (operacion: OperacionContable) => boolean) =>
    operaciones.filter(filtro).length;
  return {
    operaciones: operaciones.length,
    generadas: contar((operacion) => operacion.estatus === "GENERADA"),
    porConfirmar: contar((operacion) => operacion.estatus === "POR_CONFIRMAR"),
    pendientes: contar((operacion) => operacion.estatus === "PENDIENTE"),
    fueraDeMoneda: contar((operacion) => operacion.estatus === "FUERA_DE_MONEDA"),
    conciliadas: contar(
      (operacion) =>
        (operacion.tipo === "COBRO" || operacion.tipo === "PAGO") && operacion.conciliado,
    ),
  };
}
