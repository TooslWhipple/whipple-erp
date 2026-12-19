import type { FechaISO } from "@/nucleo/tipos";

import { LIENZO } from "../datos/planos";
import {
  TODAS,
  categoriaLocal,
  contratosPorLocal,
  ocupacionDeConjunto,
  resumirPlaza,
  type CategoriaLocal,
  type ResumenPlaza,
} from "../dominio/ocupacion";
import type { ContratoRenta, EstatusPlaza, Local, Planta, Plaza } from "../dominio/tipos";

/*
 * Arma la pantalla Plazas y locales con las funciones del dominio: filtros e
 * indicadores de la lista, y los locales de cada planta para el plano.
 */

export interface FiltroPlazas {
  /** Ciudad, o `TODAS`. */
  ciudad: string;
  estatus: typeof TODAS | EstatusPlaza;
}

export const FILTRO_INICIAL: FiltroPlazas = { ciudad: TODAS, estatus: TODAS };

export interface FilaPlaza {
  plaza: Plaza;
  locales: Local[];
  resumen: ResumenPlaza;
}

/** Una fila por plaza con sus locales y su resumen, en el orden de las plazas. */
export function filasPlazas(
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): FilaPlaza[] {
  const localesPorPlaza = new Map<string, Local[]>();
  for (const local of locales) {
    localesPorPlaza.set(local.plazaId, [
      ...(localesPorPlaza.get(local.plazaId) ?? []),
      local,
    ]);
  }
  const porLocal = contratosPorLocal(contratos);
  return plazas.map((plaza) => {
    const propios = localesPorPlaza.get(plaza.id) ?? [];
    const suyos = propios.flatMap((l) => porLocal.get(l.id) ?? []);
    return { plaza, locales: propios, resumen: resumirPlaza(plaza, propios, suyos, hoy) };
  });
}

/**
 * Las filas de las plazas en operación (las de preventa aún no tienen
 * ocupación que medir), de la menos ocupada a la más ocupada: lo que hay que
 * atender primero va arriba. Empata por nombre.
 */
export function filasEnOperacionPorOcupacion(
  plazas: readonly Plaza[],
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): FilaPlaza[] {
  return filasPlazas(
    plazas.filter((plaza) => plaza.estatus === "EN_OPERACION"),
    locales,
    contratos,
    hoy,
  ).sort(
    (a, b) =>
      a.resumen.ocupacion - b.resumen.ocupacion ||
      a.plaza.nombre.localeCompare(b.plaza.nombre),
  );
}

export function filtrarPlazas(
  filas: readonly FilaPlaza[],
  filtro: FiltroPlazas,
): FilaPlaza[] {
  return filas.filter(
    ({ plaza }) =>
      (filtro.ciudad === TODAS || plaza.ciudad === filtro.ciudad) &&
      (filtro.estatus === TODAS || plaza.estatus === filtro.estatus),
  );
}

export interface IndicadoresPlazas {
  plazas: number;
  locales: number;
  /** Ocupación de las plazas en operación (de 0 a 1). */
  ocupacion: number;
  disponibles: number;
}

export function indicadoresPlazas(filas: readonly FilaPlaza[]): IndicadoresPlazas {
  return {
    plazas: filas.length,
    locales: filas.reduce((s, f) => s + f.resumen.total, 0),
    ocupacion: ocupacionDeConjunto(
      filas.map((f) => f.plaza),
      filas.flatMap((f) => f.locales),
    ),
    disponibles: filas.reduce((s, f) => s + f.resumen.disponibles, 0),
  };
}

export interface LocalEnPlano {
  local: Local;
  categoria: CategoriaLocal;
}

export interface PlantaConLocales {
  planta: Planta;
  locales: LocalEnPlano[];
  /** Alto del lienzo que ocupan sus locales (unidades del SVG), para no dejar espacio vacío. */
  alto: number;
}

/** Margen inferior del lienzo bajo el último local. */
const MARGEN_LIENZO = 24;

/** Locales de cada planta de la plaza, con su categoría, en el orden de sus códigos. */
export function plantasConLocales(
  plaza: Plaza,
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): PlantaConLocales[] {
  const porLocal = contratosPorLocal(contratos);
  return plaza.plantas.map((planta) => {
    const propios = locales
      .filter((l) => l.plazaId === plaza.id && l.plantaId === planta.id)
      .toSorted((a, b) => a.codigo.localeCompare(b.codigo))
      .map((local) => ({
        local,
        categoria: categoriaLocal(local, porLocal.get(local.id) ?? [], hoy),
      }));
    const fondo = Math.max(
      0,
      ...propios.map(({ local }) => local.geometria.y + local.geometria.h),
    );
    return {
      planta,
      locales: propios,
      alto: Math.min(LIENZO.alto, fondo + MARGEN_LIENZO),
    };
  });
}
