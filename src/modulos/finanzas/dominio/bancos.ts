import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { mesDe, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { CuentaBancaria, CuentaBase, MovimientoBancario } from "./tipos";

/** "BBVA · Operación Monterrey · 4821" */
export function nombreDeBanco(
  banco: Pick<CuentaBancaria, "banco" | "alias" | "terminacion">,
): string {
  return `${banco.banco} · ${banco.alias} · ${banco.terminacion}`;
}

/** Bancos donde puede caer el pago: activos, de la sucursal y la moneda de la cuenta (decisión 11). */
export function bancosParaCuenta(
  bancos: readonly CuentaBancaria[],
  cuenta: Pick<CuentaBase, "sucursalId" | "moneda">,
): CuentaBancaria[] {
  return bancos.filter(
    (banco) =>
      banco.activa &&
      banco.sucursalId === cuenta.sucursalId &&
      banco.moneda === cuenta.moneda,
  );
}

type CuentaParaSaldo = Pick<CuentaBancaria, "id" | "saldoInicial">;
type MovimientoParaSaldo = Pick<
  MovimientoBancario,
  "cuentaBancariaId" | "fecha" | "tipo" | "monto"
>;

/** Importe con signo: positivo si entra, negativo si sale. */
export function importeConSigno(
  movimiento: Pick<MovimientoBancario, "tipo" | "monto">,
): number {
  return movimiento.tipo === "INGRESO" ? movimiento.monto : -movimiento.monto;
}

function movimientosDe<T extends MovimientoParaSaldo>(
  cuenta: CuentaParaSaldo,
  movimientos: readonly T[],
): T[] {
  return movimientos.filter((movimiento) => movimiento.cuentaBancariaId === cuenta.id);
}

/** Saldo inicial más ingresos menos egresos de la cuenta. */
export function saldoDeCuenta(
  cuenta: CuentaParaSaldo,
  movimientos: readonly MovimientoParaSaldo[],
): number {
  return sumar([
    cuenta.saldoInicial,
    ...movimientosDe(cuenta, movimientos).map(importeConSigno),
  ]);
}

/** Saldo al cierre de `fecha`: cuenta los movimientos de ese día y anteriores. */
export function saldoAlDia(
  cuenta: CuentaParaSaldo,
  movimientos: readonly MovimientoParaSaldo[],
  fecha: FechaISO,
): number {
  return saldoDeCuenta(
    cuenta,
    movimientosDe(cuenta, movimientos).filter((movimiento) => movimiento.fecha <= fecha),
  );
}

/** Saldo al cierre de `fecha` de las cuentas activas en MXN de la sucursal (lo que lleva 1102). */
export function saldoBancosAlDia(
  cuentas: readonly CuentaBancaria[],
  movimientos: readonly MovimientoParaSaldo[],
  sucursalId: string,
  fecha: FechaISO,
): number {
  return sumar(
    cuentas
      .filter(
        (cuenta) =>
          cuenta.activa && cuenta.moneda === "MXN" && cuenta.sucursalId === sucursalId,
      )
      .map((cuenta) => saldoAlDia(cuenta, movimientos, fecha)),
  );
}

/** Saldo al cierre de cada día de `desde` a `hasta`; arrastra el saldo en los días sin movimientos. */
export function saldosDiarios(
  cuenta: CuentaParaSaldo,
  movimientos: readonly MovimientoParaSaldo[],
  desde: FechaISO,
  hasta: FechaISO,
): { fecha: FechaISO; saldo: number }[] {
  const propios = movimientosDe(cuenta, movimientos);
  const porDia = new Map<FechaISO, number[]>();
  for (const movimiento of propios) {
    if (movimiento.fecha > desde && movimiento.fecha <= hasta) {
      const lista = porDia.get(movimiento.fecha) ?? [];
      lista.push(importeConSigno(movimiento));
      porDia.set(movimiento.fecha, lista);
    }
  }
  const dias: { fecha: FechaISO; saldo: number }[] = [];
  let saldo = saldoAlDia(cuenta, propios, desde);
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    if (fecha !== desde) {
      saldo = sumar([saldo, ...(porDia.get(fecha) ?? [])]);
    }
    dias.push({ fecha, saldo });
  }
  return dias;
}

/** Movimientos de la cuenta del más reciente al más antiguo, con el saldo tras cada uno. */
export function movimientosConSaldo<T extends MovimientoBancario>(
  cuenta: CuentaParaSaldo,
  movimientos: readonly T[],
): (T & { saldo: number })[] {
  const ordenados = movimientosDe(cuenta, movimientos).sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) ||
      a.creadoEn.localeCompare(b.creadoEn) ||
      a.id.localeCompare(b.id),
  );
  let saldo = cuenta.saldoInicial;
  const conSaldo = ordenados.map((movimiento) => {
    saldo = redondearCentavos(saldo + importeConSigno(movimiento));
    return { ...movimiento, saldo };
  });
  return conSaldo.reverse();
}

/** El menor saldo al cierre de un día, desde el saldo inicial (para no sembrar saldos negativos). */
export function saldoMinimo(
  cuenta: CuentaParaSaldo,
  movimientos: readonly MovimientoParaSaldo[],
): number {
  const propios = movimientosDe(cuenta, movimientos);
  const fechas = [...new Set(propios.map((movimiento) => movimiento.fecha))].sort();
  return fechas.reduce(
    (minimo, fecha) => Math.min(minimo, saldoAlDia(cuenta, propios, fecha)),
    cuenta.saldoInicial,
  );
}

export interface KpisBancos {
  /** Saldo de las cuentas activas en MXN. */
  saldoTotal: number;
  ingresosDelMes: number;
  egresosDelMes: number;
  sinConciliar: number;
  /** Cuentas activas en otra moneda, que no se suman. */
  fueraDeMoneda: number;
}

/** Indicadores de la franja de bancos (decisión 15): solo cuentas activas en MXN. */
export function kpisBancos(
  cuentas: readonly CuentaBancaria[],
  movimientos: readonly MovimientoBancario[],
  hoy: FechaISO,
): KpisBancos {
  const activas = cuentas.filter((cuenta) => cuenta.activa);
  const enPesos = activas.filter((cuenta) => cuenta.moneda === "MXN");
  const idsEnPesos = new Set(enPesos.map((cuenta) => cuenta.id));
  const delMes = movimientos.filter(
    (movimiento) =>
      idsEnPesos.has(movimiento.cuentaBancariaId) &&
      mesDe(movimiento.fecha) === mesDe(hoy),
  );
  return {
    saldoTotal: sumar(enPesos.map((cuenta) => saldoDeCuenta(cuenta, movimientos))),
    ingresosDelMes: sumar(delMes.filter((m) => m.tipo === "INGRESO").map((m) => m.monto)),
    egresosDelMes: sumar(delMes.filter((m) => m.tipo === "EGRESO").map((m) => m.monto)),
    sinConciliar: movimientos.filter(
      (movimiento) =>
        !movimiento.conciliado &&
        activas.some((cuenta) => cuenta.id === movimiento.cuentaBancariaId),
    ).length,
    fueraDeMoneda: activas.length - enPesos.length,
  };
}
