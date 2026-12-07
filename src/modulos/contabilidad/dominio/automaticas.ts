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

/**
 * Las pólizas que generaría el mes: cuentas por cobrar y por pagar emitidas
 * en el mes y no canceladas, y los cobros y pagos del mes; solo en MXN y sin
 * póliza vigente (las canceladas no cuentan, así se pueden volver a generar).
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
  const id = (claveSistema: CuentaDeSistema): string => {
    const cuenta = cuentaDeSistema(claveSistema, cuentas);
    if (!cuenta) {
      throw new ErrorDeNegocio(AVISO_FALTA_CUENTA_DE_SISTEMA);
    }
    return cuenta.id;
  };
  const conPoliza = new Set(
    polizasExistentes.flatMap((poliza) =>
      poliza.estado !== "CANCELADA" && poliza.origenTipo && poliza.origenId
        ? [clave(poliza.origenTipo, poliza.origenId)]
        : [],
    ),
  );
  const pendiente = (origenTipo: OrigenTipoPoliza, origenId: string) =>
    !conPoliza.has(clave(origenTipo, origenId));
  const delMes = (fecha: FechaISO) => mesDe(fecha) === mes;
  const clasificacionDe = new Map(
    categorias.map((categoria) => [categoria.id, categoria.clasificacion]),
  );

  const polizas: PolizaPorGenerar[] = [];
  let fueraPorMoneda = 0;

  for (const cuenta of cuentasPorCobrar) {
    if (cuenta.cancelada || !delMes(cuenta.fechaEmision)) continue;
    if (cuenta.moneda !== "MXN") {
      fueraPorMoneda += 1;
      continue;
    }
    if (!pendiente("CXC", cuenta.id)) continue;
    polizas.push({
      sucursalId: cuenta.sucursalId,
      tipo: "DIARIO",
      fecha: cuenta.fechaEmision,
      concepto: `Cuenta por cobrar ${cuenta.folio}`,
      origenTipo: "CXC",
      origenId: cuenta.id,
      movimientos: movimientos([
        { cuentaId: id("CLIENTES"), cargo: cuenta.total },
        { cuentaId: id("VENTAS"), abono: cuenta.subtotal },
        { cuentaId: id("IVA_TRASLADADO"), abono: cuenta.iva },
      ]),
    });
  }

  for (const cuenta of cuentasPorPagar) {
    if (cuenta.cancelada || !delMes(cuenta.fechaEmision)) continue;
    if (cuenta.moneda !== "MXN") {
      fueraPorMoneda += 1;
      continue;
    }
    if (!pendiente("CXP", cuenta.id)) continue;
    const clasificacion =
      cuenta.clasificacion ??
      (cuenta.categoriaId ? clasificacionDe.get(cuenta.categoriaId) : undefined) ??
      "OTROS";
    polizas.push({
      sucursalId: cuenta.sucursalId,
      tipo: "DIARIO",
      fecha: cuenta.fechaEmision,
      concepto: `Cuenta por pagar ${cuenta.folio}`,
      origenTipo: "CXP",
      origenId: cuenta.id,
      movimientos: movimientos([
        { cuentaId: id(CUENTA_DE_CLASIFICACION[clasificacion]), cargo: cuenta.subtotal },
        { cuentaId: id("IVA_ACREDITABLE"), cargo: cuenta.iva },
        { cuentaId: id("PROVEEDORES"), abono: cuenta.total },
      ]),
    });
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
    polizas.push({
      sucursalId: pago.sucursalId,
      tipo: esCobro ? "INGRESO" : "EGRESO",
      fecha: pago.fecha,
      concepto: `${esCobro ? "Cobro" : "Pago"} de ${cuenta.folio}`,
      origenTipo,
      origenId: pago.id,
      movimientos: esCobro
        ? movimientos([
            { cuentaId: id("BANCOS"), cargo: pago.monto },
            { cuentaId: id("CLIENTES"), abono: pago.monto },
          ])
        : movimientos([
            { cuentaId: id("PROVEEDORES"), cargo: pago.monto },
            { cuentaId: id("BANCOS"), abono: pago.monto },
          ]),
    });
  }

  return { polizas, fueraPorMoneda };
}
