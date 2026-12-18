import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  CuentaBase,
  CuentaPorCobrar,
  CuentaPorPagar,
  Pago,
  RangoAntiguedad,
} from "./tipos";

/** Rangos de antigüedad en orden, del saldo corriente al más atrasado. */
export const RANGOS_ANTIGUEDAD: readonly RangoAntiguedad[] = [
  "CORRIENTE",
  "1-30",
  "31-60",
  "61-90",
  "+90",
];

export const ETIQUETA_RANGO_ANTIGUEDAD: Record<RangoAntiguedad, string> = {
  CORRIENTE: "Corriente",
  "1-30": "1 a 30 días",
  "31-60": "31 a 60 días",
  "61-90": "61 a 90 días",
  "+90": "Más de 90 días",
};

/** Días de vencida para el rango (0 o menos: corriente). */
export function rangoAntiguedad(diasVencida: number): RangoAntiguedad {
  if (diasVencida <= 0) return "CORRIENTE";
  if (diasVencida <= 30) return "1-30";
  if (diasVencida <= 60) return "31-60";
  if (diasVencida <= 90) return "61-90";
  return "+90";
}

/** Cuentas que entran en antigüedad y deudores: vigentes, con saldo y en pesos. */
function conSaldoEnPesos<T extends CuentaBase>(cuentas: readonly T[]): T[] {
  return cuentas.filter(
    (cuenta) =>
      !cuenta.cancelada && redondearCentavos(cuenta.saldo) > 0 && cuenta.moneda === "MXN",
  );
}

/** Días que lleva vencida (0 si no tiene vencimiento o no ha vencido). */
function diasVencida(
  cuenta: Pick<CuentaBase, "fechaVencimiento">,
  hoy: FechaISO,
): number {
  return cuenta.fechaVencimiento === undefined
    ? 0
    : Math.max(0, diasEntre(cuenta.fechaVencimiento, hoy));
}

/**
 * Saldo por rango de antigüedad, siempre los cinco. Solo cuentas no
 * canceladas, con saldo y en MXN; las que no tienen vencimiento son corriente.
 */
export function antiguedadSaldos(
  cuentas: readonly CuentaBase[],
  hoy: FechaISO,
): { rango: RangoAntiguedad; cuentas: number; monto: number }[] {
  const porRango = new Map<RangoAntiguedad, number[]>(
    RANGOS_ANTIGUEDAD.map((rango) => [rango, []]),
  );
  for (const cuenta of conSaldoEnPesos(cuentas)) {
    porRango.get(rangoAntiguedad(diasVencida(cuenta, hoy)))?.push(cuenta.saldo);
  }
  return RANGOS_ANTIGUEDAD.map((rango) => {
    const saldos = porRango.get(rango) ?? [];
    return { rango, cuentas: saldos.length, monto: sumar(saldos) };
  });
}

export interface KpisCartera {
  /** Total de las cuentas vigentes, incluidas las saldadas. */
  facturado: number;
  /** Saldo pendiente. */
  saldo: number;
  /** Cobrado o pagado, incluidas las saldadas. */
  pagado: number;
  vencido: number;
  cuentasVencidas: number;
  /** Saldo que vence de hoy a siete días. */
  porVencer: number;
  cuentasPorVencer: number;
  /** Cuentas vigentes en otra moneda, que no se suman. */
  fueraDeMoneda: number;
}

/** Vencido entre saldo; `undefined` sin saldo, para no dividir entre cero. */
export function fraccionVencida(
  kpis: Pick<KpisCartera, "saldo" | "vencido">,
): number | undefined {
  return kpis.saldo > 0 ? kpis.vencido / kpis.saldo : undefined;
}

/** Días hacia adelante que cuentan como "por vencer". */
export const DIAS_POR_VENCER = 7;

/** Indicadores de cartera: cuentas no canceladas y en MXN; avisa cuántas quedan fuera por moneda. */
export function kpisCartera(cuentas: readonly CuentaBase[], hoy: FechaISO): KpisCartera {
  const vigentes = cuentas.filter((cuenta) => !cuenta.cancelada);
  const enPesos = vigentes.filter((cuenta) => cuenta.moneda === "MXN");
  const conSaldo = enPesos.filter((cuenta) => redondearCentavos(cuenta.saldo) > 0);
  const vencidas = conSaldo.filter((cuenta) => diasVencida(cuenta, hoy) > 0);
  const porVencer = conSaldo.filter((cuenta) => {
    if (cuenta.fechaVencimiento === undefined) return false;
    const faltan = diasEntre(hoy, cuenta.fechaVencimiento);
    return faltan >= 0 && faltan <= DIAS_POR_VENCER;
  });
  return {
    facturado: sumar(enPesos.map((cuenta) => cuenta.total)),
    saldo: sumar(conSaldo.map((cuenta) => cuenta.saldo)),
    pagado: sumar(enPesos.map((cuenta) => cuenta.pagado)),
    vencido: sumar(vencidas.map((cuenta) => cuenta.saldo)),
    cuentasVencidas: vencidas.length,
    porVencer: sumar(porVencer.map((cuenta) => cuenta.saldo)),
    cuentasPorVencer: porVencer.length,
    fueraDeMoneda: vigentes.length - enPesos.length,
  };
}

/** Cliente o proveedor de la cuenta. */
export function terceroDeCuenta(cuenta: CuentaPorCobrar | CuentaPorPagar): string {
  return "clienteId" in cuenta ? cuenta.clienteId : cuenta.proveedorId;
}

/**
 * Terceros con saldo vencido, de mayor a menor. Mismo filtro que la
 * antigüedad; el atraso es el mayor entre sus cuentas vencidas.
 */
export function deudores(
  cuentas: readonly (CuentaPorCobrar | CuentaPorPagar)[],
  hoy: FechaISO,
): { terceroId: string; saldoVencido: number; diasDeAtraso: number }[] {
  const porTercero = new Map<string, { saldos: number[]; diasDeAtraso: number }>();
  for (const cuenta of conSaldoEnPesos(cuentas)) {
    const dias = diasVencida(cuenta, hoy);
    if (dias <= 0) continue;
    const terceroId = terceroDeCuenta(cuenta);
    const acumulado = porTercero.get(terceroId) ?? { saldos: [], diasDeAtraso: 0 };
    acumulado.saldos.push(cuenta.saldo);
    acumulado.diasDeAtraso = Math.max(acumulado.diasDeAtraso, dias);
    porTercero.set(terceroId, acumulado);
  }
  return [...porTercero.entries()]
    .map(([terceroId, { saldos, diasDeAtraso }]) => ({
      terceroId,
      saldoVencido: sumar(saldos),
      diasDeAtraso,
    }))
    .filter((deudor) => deudor.saldoVencido > 0)
    .sort(
      (a, b) => b.saldoVencido - a.saldoVencido || a.terceroId.localeCompare(b.terceroId),
    );
}

/** Ids de las cuentas en pesos y no canceladas: las únicas que llegan a los libros. */
function idsEnPesos(cuentas: readonly CuentaBase[]): Set<string> {
  return new Set(
    cuentas
      .filter((cuenta) => !cuenta.cancelada && cuenta.moneda === "MXN")
      .map((cuenta) => cuenta.id),
  );
}

/**
 * Saldo de la cartera de la sucursal al cierre de `fecha`: de las cuentas en
 * MXN no canceladas emitidas hasta ese día, el total menos sus pagos con fecha
 * hasta ese día. Sirve para cobrar y para pagar (es lo que llevan 1201 y 2101).
 */
export function saldoCarteraAlDia(
  cuentas: readonly CuentaBase[],
  pagos: readonly Pago[],
  sucursalId: string,
  fecha: FechaISO,
): number {
  const emitidas = cuentas.filter(
    (cuenta) => cuenta.sucursalId === sucursalId && cuenta.fechaEmision <= fecha,
  );
  const ids = idsEnPesos(emitidas);
  const pagado = pagos
    .filter((pago) => ids.has(pago.cuentaId) && pago.fecha <= fecha)
    .map((pago) => pago.monto);
  const total = emitidas
    .filter((cuenta) => ids.has(cuenta.id))
    .map((cuenta) => cuenta.total);
  return redondearCentavos(sumar(total) - sumar(pagado));
}

/**
 * Efectivo neto de la sucursal al cierre de `fecha`: cobros menos pagos sin
 * cuenta bancaria, de cuentas en MXN no canceladas. Es el mismo criterio con
 * que las pólizas automáticas mandan un cobro o un pago a caja.
 */
export function efectivoNetoAlDia(
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  pagos: readonly Pago[],
  sucursalId: string,
  fecha: FechaISO,
): number {
  const porCobrar = idsEnPesos(cuentasPorCobrar);
  const porPagar = idsEnPesos(cuentasPorPagar);
  const enEfectivo = pagos.filter(
    (pago) =>
      pago.sucursalId === sucursalId &&
      pago.cuentaBancariaId === undefined &&
      pago.fecha <= fecha,
  );
  const cobros = enEfectivo
    .filter((pago) => pago.tipo === "COBRO" && porCobrar.has(pago.cuentaId))
    .map((pago) => pago.monto);
  const pagados = enEfectivo
    .filter((pago) => pago.tipo === "PAGO" && porPagar.has(pago.cuentaId))
    .map((pago) => pago.monto);
  return redondearCentavos(sumar(cobros) - sumar(pagados));
}
