import type { Categoria, ClasificacionGasto } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar, Pago } from "@/modulos/finanzas";
import { mesDe } from "@/nucleo/fechas";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  AVISO_FALTA_CUENTA_DE_SISTEMA,
  cuentaDeSistema,
  type CuentaDeSistema,
} from "./cuentas";
import type {
  CuentaContable,
  MovimientoPoliza,
  OrigenTipoPoliza,
  Poliza,
  TipoPoliza,
} from "./tipos";

/*
 * Pólizas automáticas del mes (decisión 4): una póliza aplicada por cada
 * operación de finanzas en MXN que aún no tenga póliza vigente.
 */

/** Lo que la generación necesita guardar; folio, estado y origen los pone el servicio. */
export interface PolizaPorGenerar {
  sucursalId: string;
  tipo: TipoPoliza;
  fecha: FechaISO;
  concepto: string;
  origenTipo: OrigenTipoPoliza;
  origenId: string;
  movimientos: MovimientoPoliza[];
}

export interface ResultadoPorGenerar {
  polizas: PolizaPorGenerar[];
  /** Operaciones del mes que no generan póliza por estar en dólares. */
  fueraPorMoneda: number;
}

/** Cuenta de cargo de una cuenta por pagar según su clasificación. */
const CUENTA_DE_CLASIFICACION: Record<ClasificacionGasto, CuentaDeSistema> = {
  MATERIALES: "COSTO_MATERIALES",
  MANO_DE_OBRA: "COSTO_MANO_DE_OBRA",
  OTROS: "GASTOS_GENERALES",
};

/** El último mes con pólizas sembradas, o `null` si no hay semilla (modo en blanco). */
export function ultimoMesSembrado(polizas: readonly Poliza[]): string | null {
  return polizas.reduce<string | null>((ultimo, poliza) => {
    if (poliza.origen !== "SEMILLA") {
      return ultimo;
    }
    const mes = mesDe(poliza.fecha);
    return ultimo === null || mes > ultimo ? mes : ultimo;
  }, null);
}

/**
 * Un mes ("AAAA-MM") se puede generar si es posterior al último mes sembrado
 * y no es posterior al mes en curso. Sin semilla, cualquier mes hasta el actual.
 */
export function esMesGenerable(
  mes: string,
  polizas: readonly Poliza[],
  hoy: FechaISO,
): boolean {
  const sembrado = ultimoMesSembrado(polizas);
  return mes <= mesDe(hoy) && (sembrado === null || mes > sembrado);
}

function clave(origenTipo: OrigenTipoPoliza, origenId: string): string {
  return `${origenTipo}:${origenId}`;
}

/** Movimientos sin los de importe cero. */
function movimientos(
  renglones: readonly { cuentaId: string; cargo?: number; abono?: number }[],
): MovimientoPoliza[] {
  return renglones
    .map((renglon) => ({
      cuentaId: renglon.cuentaId,
      cargo: renglon.cargo ?? 0,
      abono: renglon.abono ?? 0,
    }))
    .filter((movimiento) => movimiento.cargo > 0 || movimiento.abono > 0);
}

/** Id de una cuenta de sistema del catálogo; sin ella, la generación no puede seguir. */
function idDeSistema(
  claveSistema: CuentaDeSistema,
  cuentas: readonly CuentaContable[],
): string {
  const cuenta = cuentaDeSistema(claveSistema, cuentas);
  if (!cuenta) {
    throw new ErrorDeNegocio(AVISO_FALTA_CUENTA_DE_SISTEMA);
  }
  return cuenta.id;
}

/**
 * Póliza de diario de una cuenta por cobrar: cargo a clientes por el total,
 * abono a ventas por el subtotal y al IVA trasladado. Va en `fecha`, que por
 * omisión es la de emisión.
 */
export function polizaDeCuentaPorCobrar(
  cuenta: CuentaPorCobrar,
  cuentas: readonly CuentaContable[],
  fecha: FechaISO = cuenta.fechaEmision,
): PolizaPorGenerar {
  const id = (claveSistema: CuentaDeSistema) => idDeSistema(claveSistema, cuentas);
  return {
    sucursalId: cuenta.sucursalId,
    tipo: "DIARIO",
    fecha,
    concepto: `Cuenta por cobrar ${cuenta.folio}`,
    origenTipo: "CXC",
    origenId: cuenta.id,
    movimientos: movimientos([
      { cuentaId: id("CLIENTES"), cargo: cuenta.total },
      { cuentaId: id("VENTAS"), abono: cuenta.subtotal },
      { cuentaId: id("IVA_TRASLADADO"), abono: cuenta.iva },
    ]),
  };
}

/**
 * Póliza de diario de una cuenta por pagar: cargo al costo o gasto de su
 * clasificación (la propia, la de su categoría o «otros») y al IVA
 * acreditable, abono a proveedores por el total.
 */
export function polizaDeCuentaPorPagar(
  cuenta: CuentaPorPagar,
  categorias: readonly Categoria[],
  cuentas: readonly CuentaContable[],
  fecha: FechaISO = cuenta.fechaEmision,
): PolizaPorGenerar {
  const id = (claveSistema: CuentaDeSistema) => idDeSistema(claveSistema, cuentas);
  const clasificacion =
    cuenta.clasificacion ??
    (cuenta.categoriaId
      ? categorias.find((categoria) => categoria.id === cuenta.categoriaId)?.clasificacion
      : undefined) ??
    "OTROS";
  return {
    sucursalId: cuenta.sucursalId,
    tipo: "DIARIO",
    fecha,
    concepto: `Cuenta por pagar ${cuenta.folio}`,
    origenTipo: "CXP",
    origenId: cuenta.id,
    movimientos: movimientos([
      { cuentaId: id(CUENTA_DE_CLASIFICACION[clasificacion]), cargo: cuenta.subtotal },
      { cuentaId: id("IVA_ACREDITABLE"), cargo: cuenta.iva },
      { cuentaId: id("PROVEEDORES"), abono: cuenta.total },
    ]),
  };
}

/** Las claves "TIPO:id" de las operaciones que ya tienen una póliza no cancelada. */
export function operacionesConPoliza(polizas: readonly Poliza[]): Set<string> {
  return new Set(
    polizas.flatMap((poliza) =>
      poliza.estado !== "CANCELADA" && poliza.origenTipo && poliza.origenId
        ? [clave(poliza.origenTipo, poliza.origenId)]
        : [],
    ),
  );
}

/** ¿La operación ya tiene una póliza no cancelada? */
export function tienePolizaVigente(
  polizas: readonly Poliza[],
  origenTipo: OrigenTipoPoliza,
  origenId: string,
): boolean {
  return operacionesConPoliza(polizas).has(clave(origenTipo, origenId));
}

/**
 * Las pólizas que generaría el mes: cuentas por cobrar y por pagar emitidas
 * en el mes y no canceladas, y los cobros y pagos del mes; solo en MXN y sin
 * póliza vigente (las canceladas no cuentan, así se pueden volver a generar).
 * Un cobro o pago con cuenta bancaria va a bancos; sin ella, a caja.
 */
export function polizasPorGenerar(
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  pagos: readonly Pago[],
  categorias: readonly Categoria[],
  cuentas: readonly CuentaContable[],
  polizasExistentes: readonly Poliza[],
  mes: string,
): ResultadoPorGenerar {
  const id = (claveSistema: CuentaDeSistema) => idDeSistema(claveSistema, cuentas);
  const conPoliza = operacionesConPoliza(polizasExistentes);
  const pendiente = (origenTipo: OrigenTipoPoliza, origenId: string) =>
    !conPoliza.has(clave(origenTipo, origenId));
  const delMes = (fecha: FechaISO) => mesDe(fecha) === mes;

  const polizas: PolizaPorGenerar[] = [];
  let fueraPorMoneda = 0;

  for (const cuenta of cuentasPorCobrar) {
    if (cuenta.cancelada || !delMes(cuenta.fechaEmision)) continue;
    if (cuenta.moneda !== "MXN") {
      fueraPorMoneda += 1;
      continue;
    }
    if (!pendiente("CXC", cuenta.id)) continue;
    polizas.push(polizaDeCuentaPorCobrar(cuenta, cuentas));
  }

  for (const cuenta of cuentasPorPagar) {
    if (cuenta.cancelada || !delMes(cuenta.fechaEmision)) continue;
    if (cuenta.moneda !== "MXN") {
      fueraPorMoneda += 1;
      continue;
    }
    if (!pendiente("CXP", cuenta.id)) continue;
    polizas.push(polizaDeCuentaPorPagar(cuenta, categorias, cuentas));
  }

  const porCobrar = new Map(cuentasPorCobrar.map((cuenta) => [cuenta.id, cuenta]));
  const porPagar = new Map(cuentasPorPagar.map((cuenta) => [cuenta.id, cuenta]));
  for (const pago of pagos) {
    if (!delMes(pago.fecha)) continue;
    const esCobro = pago.tipo === "COBRO";
    const cuenta = esCobro ? porCobrar.get(pago.cuentaId) : porPagar.get(pago.cuentaId);
    if (!cuenta || cuenta.cancelada) continue;
    if (cuenta.moneda !== "MXN") {
      fueraPorMoneda += 1;
      continue;
    }
    const origenTipo: OrigenTipoPoliza = esCobro ? "COBRO" : "PAGO";
    if (!pendiente(origenTipo, pago.id)) continue;
    const disponible = id(pago.cuentaBancariaId === undefined ? "CAJA" : "BANCOS");
    polizas.push({
      sucursalId: pago.sucursalId,
      tipo: esCobro ? "INGRESO" : "EGRESO",
      fecha: pago.fecha,
      concepto: `${esCobro ? "Cobro" : "Pago"} de ${cuenta.folio}`,
      origenTipo,
      origenId: pago.id,
      movimientos: esCobro
        ? movimientos([
            { cuentaId: disponible, cargo: pago.monto },
            { cuentaId: id("CLIENTES"), abono: pago.monto },
          ])
        : movimientos([
            { cuentaId: id("PROVEEDORES"), cargo: pago.monto },
            { cuentaId: disponible, abono: pago.monto },
          ]),
    });
  }

  return { polizas, fueraPorMoneda };
}
