import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import type { FechaISO } from "@/nucleo/tipos";

import { contratoVigenteDe, contratosPorLocal } from "../dominio/ocupacion";
import {
  MARGEN_AJUSTADO,
  cumplimientoPlan,
  rentaVsMinimo,
  rentasDeLocales,
  type CumplimientoPlan,
  type RangoRenta,
} from "../dominio/rentas";
import type { CambioDePrecio, ContratoRenta, Local, Plaza } from "../dominio/tipos";
import { margenesDeLocal, type MargenesLocal } from "../plazas/agregados-local";

/*
 * Arma la pantalla Precios y reglas: la vista por local, los cambios por
 * aprobar, las reglas y la meta de cada plaza y el reporte de precios contra
 * mínimo (lógica de `reportePrecios` de finco).
 */

function promedio(valores: readonly number[]): number {
  return valores.length === 0 ? 0 : valores.reduce((s, v) => s + v, 0) / valores.length;
}

function porId<T extends { id: string }>(filas: readonly T[]): Map<string, T> {
  return new Map(filas.map((f) => [f.id, f]));
}

/* ------------------------------------------------------------------ Locales */

export interface FilaLocalPrecio extends MargenesLocal {
  local: Local;
  plaza: Plaza;
}

export function filasLocalesPrecios(
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): FilaLocalPrecio[] {
  const plazaDe = porId(plazas);
  const porLocal = contratosPorLocal(contratos);
  return locales.flatMap((local) => {
    const plaza = plazaDe.get(local.plazaId);
    if (!plaza) return [];
    const vigente = contratoVigenteDe(local.id, porLocal.get(local.id) ?? [], hoy);
    return [{ local, plaza, ...margenesDeLocal(local, vigente) }];
  });
}

/* -------------------------------------------------------- Cambios pendientes */

export interface FilaCambio {
  cambio: CambioDePrecio;
  local: Local;
  plaza: Plaza;
}

/** Cada cambio con su local y su plaza; sale el que no tiene a la vista los dos. */
function conLocalYPlaza(
  cambios: readonly CambioDePrecio[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
): FilaCambio[] {
  const localDe = porId(locales);
  const plazaDe = porId(plazas);
  return cambios.flatMap((cambio) => {
    const local = localDe.get(cambio.localId);
    const plaza = local ? plazaDe.get(local.plazaId) : undefined;
    return local && plaza ? [{ cambio, local, plaza }] : [];
  });
}

/** Los cambios por aprobar, por plaza y código de local. */
export function filasCambiosPendientes(
  cambios: readonly CambioDePrecio[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
): FilaCambio[] {
  return conLocalYPlaza(
    cambios.filter((c) => c.estado === "PENDIENTE"),
    locales,
    plazas,
  ).sort(
    (a, b) =>
      a.plaza.nombre.localeCompare(b.plaza.nombre, "es") ||
      a.local.codigo.localeCompare(b.local.codigo),
  );
}

/* ------------------------------------------------------ Cambios resueltos */

/** Quién resolvió un cambio que aplicó la actualización automática. */
export const RESUELTO_AUTOMATICO = "Automático";

export interface FilaCambioResuelto extends FilaCambio {
  /** Nombre de quien lo resolvió, «Automático» si fue el sistema, o «—». */
  resolvio: string;
}

/**
 * El historial de cambios de precio: los aprobados y los rechazados, del más
 * reciente al más antiguo (por la fecha en que se resolvieron y luego por
 * año), con el nombre de quien los resolvió.
 */
export function filasCambiosResueltos(
  cambios: readonly CambioDePrecio[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
  nombresDeUsuario: ReadonlyMap<string, string>,
): FilaCambioResuelto[] {
  return conLocalYPlaza(
    cambios.filter((c) => c.estado !== "PENDIENTE"),
    locales,
    plazas,
  )
    .map((fila) => {
      const { resueltoPor } = fila.cambio;
      return {
        ...fila,
        resolvio:
          resueltoPor === undefined
            ? "—"
            : resueltoPor === USUARIO_SISTEMA
              ? RESUELTO_AUTOMATICO
              : (nombresDeUsuario.get(resueltoPor) ?? resueltoPor),
      };
    })
    .sort(
      (a, b) =>
        b.cambio.actualizadoEn.localeCompare(a.cambio.actualizadoEn) ||
        b.cambio.anio - a.cambio.anio ||
        a.local.codigo.localeCompare(b.local.codigo),
    );
}

/* ------------------------------------------------------- Reglas de la plaza */

export interface FilaPlazaReglas {
  plaza: Plaza;
  heredan: number;
  propias: number;
  cumplimiento: CumplimientoPlan;
  /** El cumplimiento real alcanza la meta de la plaza. */
  enMeta: boolean;
}

export function filasPlazasReglas(
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): FilaPlazaReglas[] {
  return plazas.map((plaza) => {
    const propios = locales.filter((l) => l.plazaId === plaza.id);
    const rentas = rentasDeLocales(propios, contratos, hoy);
    const cumplimiento = cumplimientoPlan(rentas.ocupados, rentas.disponibles);
    return {
      plaza,
      heredan: propios.filter((l) => l.origenRegla === "HEREDADA").length,
      propias: propios.filter((l) => l.origenRegla === "PERSONALIZADA").length,
      cumplimiento,
      enMeta: cumplimiento.cumplimientoPct >= plaza.metaCumplimientoPct,
    };
  });
}

/* ------------------------------------------------ Precios contra mínimo */

export interface FilaReporteLocal {
  local: Local;
  rentaMensual: number;
  /** Renta contra mínimo, como fracción. */
  margen: number;
  rango: RangoRenta;
}

export interface FilaReportePlaza {
  plaza: Plaza;
  /** Locales de la plaza que no están en preventa. */
  locales: number;
  rentados: number;
  precioPromedio: number;
  minimoPromedio: number;
  rentaPromedio: number;
  /** Promedio de los márgenes de sus locales rentados (fracción). */
  margen: number;
  /** Rentados con margen menor que 5%, incluidos los que están bajo el mínimo. */
  ajustados: number;
  detalle: FilaReporteLocal[];
}

/**
 * Reporte «Precios contra mínimo» (decisión 10): plazas en operación con al
 * menos un local rentado, sin locales en preventa, de menor a mayor margen.
 */
export function reportePrecios(
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): FilaReportePlaza[] {
  const porLocal = contratosPorLocal(contratos);
  return plazas
    .filter((p) => p.estatus === "EN_OPERACION")
    .map((plaza) => {
      const propios = locales.filter(
        (l) => l.plazaId === plaza.id && l.estatus !== "PREVENTA",
      );
      const detalle = propios.flatMap((local) => {
        const vigente =
          local.estatus === "OCUPADO"
            ? contratoVigenteDe(local.id, porLocal.get(local.id) ?? [], hoy)
            : undefined;
        if (!vigente) return [];
        const comparacion = rentaVsMinimo(vigente.rentaMensual, local.precioMinimo);
        return [
          {
            local,
            rentaMensual: vigente.rentaMensual,
            margen: comparacion.diferenciaPct / 100,
            rango: comparacion.rango,
          },
        ];
      });
      return {
        plaza,
        locales: propios.length,
        rentados: detalle.length,
        precioPromedio: promedio(propios.map((l) => l.precioVigente)),
        minimoPromedio: promedio(propios.map((l) => l.precioMinimo)),
        rentaPromedio: promedio(detalle.map((d) => d.rentaMensual)),
        margen: promedio(detalle.map((d) => d.margen)),
        ajustados: detalle.filter((d) => d.margen < MARGEN_AJUSTADO).length,
        detalle: detalle.toSorted((a, b) => a.margen - b.margen),
      };
    })
    .filter((fila) => fila.rentados > 0)
    .sort((a, b) => a.margen - b.margen);
}

export interface ResumenReporte {
  /** Margen ponderado por locales rentados (fracción). */
  margenGlobal: number;
  ajustados: number;
  rentados: number;
}

export function resumenReporte(filas: readonly FilaReportePlaza[]): ResumenReporte {
  const rentados = filas.reduce((s, f) => s + f.rentados, 0);
  return {
    margenGlobal:
      rentados === 0
        ? 0
        : filas.reduce((s, f) => s + f.margen * f.rentados, 0) / rentados,
    ajustados: filas.reduce((s, f) => s + f.ajustados, 0),
    rentados,
  };
}
