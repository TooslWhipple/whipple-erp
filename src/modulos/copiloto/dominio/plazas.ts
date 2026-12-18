import type { TonoChip } from "@/components/shared";
import { kpisCartera, type CuentaPorCobrar } from "@/modulos/finanzas";
import {
  TONO_RANGO_OCUPACION,
  TONO_RANGO_RENTA,
  contratoIdDeCuenta,
  contratoVigenteDe,
  esCuentaDeRenta,
  rangoOcupacion,
  rentaVsMinimo,
  type ContratoRenta,
  type Local,
  type OcupacionMensual,
  type Plaza,
  type RentaVsMinimo,
} from "@/modulos/inmuebles";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Reglas del copiloto de plazas (sub-plan 21d): agrupan por plaza lo que
 * guardan inmuebles y finanzas. Puras y sin React; solo leen.
 */

/** Estados que la demo cuenta como «el norte» para las preguntas por región. */
export const ESTADOS_DEL_NORTE: readonly string[] = ["Nuevo León", "Coahuila"];

export function esDelNorte(plaza: Pick<Plaza, "estado">): boolean {
  return ESTADOS_DEL_NORTE.includes(plaza.estado);
}

/** Las plazas que ya rentan: las de preventa aún no tienen ocupación que medir. */
export function plazasEnOperacion<P extends Pick<Plaza, "estatus">>(
  plazas: readonly P[],
): P[] {
  return plazas.filter((plaza) => plaza.estatus === "EN_OPERACION");
}

/** Tono de una ocupación (fracción de 0 a 1) según los rangos de inmuebles. */
export function tonoDeOcupacion(fraccion: number): TonoChip {
  return TONO_RANGO_OCUPACION[rangoOcupacion(fraccion)];
}

export interface PuntoDeOcupacion {
  /** «AAAA-MM». */
  mes: string;
  ocupados: number;
  locales: number;
  /** Ocupados entre locales, de 0 a 1. */
  fraccion: number;
}

/**
 * Serie mensual de ocupación de las plazas dadas, del mes más viejo al actual:
 * cada mes suma los ocupados y los locales de esas plazas.
 */
export function serieDeOcupacion(
  historico: readonly OcupacionMensual[],
  plazaIds: readonly string[],
): PuntoDeOcupacion[] {
  const ids = new Set(plazaIds);
  const porMes = new Map<string, { ocupados: number; locales: number }>();
  for (const fila of historico) {
    if (!ids.has(fila.plazaId)) continue;
    const suma = porMes.get(fila.mes) ?? { ocupados: 0, locales: 0 };
    suma.ocupados += fila.ocupados;
    suma.locales += fila.locales;
    porMes.set(fila.mes, suma);
  }
  return [...porMes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, { ocupados, locales }]) => ({
      mes,
      ocupados,
      locales,
      fraccion: locales > 0 ? ocupados / locales : 0,
    }));
}

export interface RentaDeLocal {
  local: Local;
  plaza: Plaza;
  contrato: ContratoRenta;
  comparacion: RentaVsMinimo;
  tono: TonoChip;
}

/**
 * La renta vigente de cada local rentado contra su mínimo autorizado, del
 * margen más apretado al más holgado (debajo del mínimo, primero).
 */
export function rentasContraMinimo(
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): RentaDeLocal[] {
  const plazaDe = new Map(plazas.map((plaza) => [plaza.id, plaza]));
  return locales
    .flatMap((local) => {
      const plaza = plazaDe.get(local.plazaId);
      const contrato = contratoVigenteDe(local.id, contratos, hoy);
      if (local.estatus !== "OCUPADO" || !plaza || !contrato) return [];
      const comparacion = rentaVsMinimo(contrato.rentaMensual, local.precioMinimo);
      return [
        {
          local,
          plaza,
          contrato,
          comparacion,
          tono: TONO_RANGO_RENTA[comparacion.rango],
        },
      ];
    })
    .sort(
      (a, b) =>
        a.comparacion.diferenciaPct - b.comparacion.diferenciaPct ||
        a.local.codigo.localeCompare(b.local.codigo),
    );
}

export interface CarteraDePlaza {
  plaza: Plaza;
  saldo: number;
  vencido: number;
  cuentasVencidas: number;
}

/**
 * Saldo de rentas de cada plaza, medido como la cartera de finanzas (en pesos,
 * sin canceladas): cada cuenta de renta llega a su plaza por su contrato y su
 * local. Solo las plazas con saldo, de la que más debe a la que menos.
 */
export function carteraPorPlaza(
  cuentas: readonly CuentaPorCobrar[],
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): CarteraDePlaza[] {
  const localDeContrato = new Map(contratos.map((c) => [c.id, c.localId]));
  const plazaDeLocal = new Map(locales.map((l) => [l.id, l.plazaId]));
  const plazaDeCuenta = (cuenta: CuentaPorCobrar): string | undefined => {
    if (!esCuentaDeRenta(cuenta) || cuenta.origenId === undefined) return undefined;
    const localId = localDeContrato.get(contratoIdDeCuenta(cuenta.origenId));
    return localId === undefined ? undefined : plazaDeLocal.get(localId);
  };
  return plazas
    .map((plaza) => {
      const kpis = kpisCartera(
        cuentas.filter((cuenta) => plazaDeCuenta(cuenta) === plaza.id),
        hoy,
      );
      return {
        plaza,
        saldo: kpis.saldo,
        vencido: kpis.vencido,
        cuentasVencidas: kpis.cuentasVencidas,
      };
    })
    .filter((fila) => fila.saldo > 0)
    .sort((a, b) => b.saldo - a.saldo || a.plaza.nombre.localeCompare(b.plaza.nombre));
}
