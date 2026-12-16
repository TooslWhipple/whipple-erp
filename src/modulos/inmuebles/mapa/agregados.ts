import type { PinMapa } from "@/components/shared";
import type { Coordenadas } from "@/nucleo/geo";

import {
  TODAS,
  TONO_RANGO_OCUPACION,
  ciudadesDe,
  localesPorColocar,
  ocupacion,
  ocupacionDeConjunto,
  rangoDePlaza,
  type RangoOcupacion,
} from "../dominio/ocupacion";
import type { Local, Plaza } from "../dominio/tipos";

/*
 * Arma el Mapa de plazas: un resumen por plaza, los indicadores (sobre las
 * plazas en operación), el filtro por ciudad, el orden de la lista y los pines.
 */

/** Una plaza lista para el mapa: su posición, sus cifras y su rango de ocupación. */
export interface PlazaMapa {
  id: string;
  coordenadas: Coordenadas;
  plaza: Plaza;
  locales: Local[];
  totalLocales: number;
  /** Disponibles más preventa. */
  porColocar: number;
  /** De 0 a 1 sobre todos sus locales. */
  ocupacion: number;
  /** `null` en preventa. */
  rango: RangoOcupacion | null;
}

export function resumirPlazasMapa(
  plazas: readonly Plaza[],
  locales: readonly Local[],
): PlazaMapa[] {
  const porPlaza = new Map<string, Local[]>();
  for (const local of locales) {
    porPlaza.set(local.plazaId, [...(porPlaza.get(local.plazaId) ?? []), local]);
  }
  return plazas.map((plaza) => {
    const propios = porPlaza.get(plaza.id) ?? [];
    return {
      id: plaza.id,
      coordenadas: plaza.coordenadas,
      plaza,
      locales: propios,
      totalLocales: propios.length,
      porColocar: localesPorColocar(propios),
      ocupacion: ocupacion(propios),
      rango: rangoDePlaza(plaza, propios),
    };
  });
}

export function filtrarPorCiudad(
  plazas: readonly PlazaMapa[],
  ciudad: string,
): PlazaMapa[] {
  return ciudad === TODAS ? [...plazas] : plazas.filter((p) => p.plaza.ciudad === ciudad);
}

export interface KpisMapa {
  plazas: number;
  ciudades: number;
  /** Ocupados entre los locales de las plazas en operación (de 0 a 1). */
  ocupacion: number;
  enPreventa: number;
  porColocar: number;
}

export function kpisMapa(plazas: readonly PlazaMapa[]): KpisMapa {
  const deLasPlazas = plazas.map((p) => p.plaza);
  return {
    plazas: plazas.length,
    ciudades: ciudadesDe(deLasPlazas).length,
    ocupacion: ocupacionDeConjunto(
      deLasPlazas,
      plazas.flatMap((p) => p.locales),
    ),
    enPreventa: deLasPlazas.filter((p) => p.estatus === "PREVENTA").length,
    porColocar: plazas.reduce((s, p) => s + p.porColocar, 0),
  };
}

export type OrdenLista = "OCUPACION" | "DISPONIBLES" | "NOMBRE";

export const ORDENES_LISTA: readonly { valor: OrdenLista; etiqueta: string }[] = [
  { valor: "OCUPACION", etiqueta: "Ocupación" },
  { valor: "DISPONIBLES", etiqueta: "Por colocar" },
  { valor: "NOMBRE", etiqueta: "Nombre" },
];

export function ordenarPlazasMapa(
  plazas: readonly PlazaMapa[],
  orden: OrdenLista,
): PlazaMapa[] {
  const porNombre = (a: PlazaMapa, b: PlazaMapa) =>
    a.plaza.nombre.localeCompare(b.plaza.nombre, "es");
  return [...plazas].sort((a, b) => {
    if (orden === "OCUPACION") return b.ocupacion - a.ocupacion || porNombre(a, b);
    if (orden === "DISPONIBLES") return b.porColocar - a.porColocar || porNombre(a, b);
    return porNombre(a, b);
  });
}

/** Porcentaje entero de ocupación: «86%». */
export function textoOcupacion(fraccion: number): string {
  return `${Math.round(fraccion * 100)}%`;
}

/** Un pin por plaza con su ocupación, coloreado por rango; neutro y en rombo en preventa. */
export function pinesDePlazas(plazas: readonly PlazaMapa[]): PinMapa[] {
  return plazas.map((p) =>
    p.rango
      ? {
          id: p.id,
          coordenadas: p.coordenadas,
          etiqueta: `${p.plaza.nombre}: ${textoOcupacion(p.ocupacion)} de ocupación`,
          tono: TONO_RANGO_OCUPACION[p.rango],
          valor: textoOcupacion(p.ocupacion),
          tamano: "md",
        }
      : {
          id: p.id,
          coordenadas: p.coordenadas,
          etiqueta: `${p.plaza.nombre}: en preventa`,
          tono: "neutro",
          tamano: "md",
          forma: "rombo",
        },
  );
}
