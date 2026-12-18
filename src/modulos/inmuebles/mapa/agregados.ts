import type { PinMapa } from "@/components/shared";
import type { CuentaPorCobrar } from "@/modulos/finanzas";
import { formatCantidad } from "@/nucleo/formato";
import type { Coordenadas } from "@/nucleo/geo";
import type { FechaISO } from "@/nucleo/tipos";

import {
  TODAS,
  TONO_RANGO_OCUPACION,
  ciudadesDe,
  localesPorColocar,
  ocupacion,
  ocupacionDeConjunto,
  proximosVencimientos,
  rangoDePlaza,
  rangoOcupacion,
  type RangoOcupacion,
} from "../dominio/ocupacion";
import type { ContratoRenta, Local, Plaza } from "../dominio/tipos";
import { cobradoAlDia, facturadoDelMes } from "../operacion/cobranza-de-rentas/agregados";
import { cuentasDeRentaDeLocales } from "../operacion/dominio/rentas";

/*
 * Arma el Mapa de plazas: un resumen por plaza, los indicadores (sobre las
 * plazas en operación), el filtro por ciudad, el orden de la lista, los pines
 * y el panorama de la cabecera con sus dos paneles laterales.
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

/** Las plazas con algún local por colocar (disponible o en preventa). */
export function soloConDisponibilidad(plazas: readonly PlazaMapa[]): PlazaMapa[] {
  return plazas.filter((p) => p.porColocar > 0);
}

export interface OcupacionDeCiudad {
  ciudad: string;
  /** Plazas en operación de la ciudad. */
  plazas: number;
  /** De 0 a 1 sobre los locales de esas plazas. */
  ocupacion: number;
  rango: RangoOcupacion;
}

/**
 * Ocupación por ciudad, solo con las plazas en operación (una plaza en
 * preventa aún no tiene ocupación): de la ciudad con más plazas a la de menos.
 */
export function ocupacionPorCiudad(plazas: readonly PlazaMapa[]): OcupacionDeCiudad[] {
  const enOperacion = plazas.filter((p) => p.plaza.estatus === "EN_OPERACION");
  return ciudadesDe(enOperacion.map((p) => p.plaza))
    .map((ciudad) => {
      const deLaCiudad = enOperacion.filter((p) => p.plaza.ciudad === ciudad);
      const fraccion = ocupacionDeConjunto(
        deLaCiudad.map((p) => p.plaza),
        deLaCiudad.flatMap((p) => p.locales),
      );
      return {
        ciudad,
        plazas: deLaCiudad.length,
        ocupacion: fraccion,
        rango: rangoOcupacion(fraccion),
      };
    })
    .sort((a, b) => b.plazas - a.plazas || a.ciudad.localeCompare(b.ciudad, "es"));
}

/** Cuántas plazas lista «Más disponibilidad». */
export const PLAZAS_CON_MAS_DISPONIBILIDAD = 6;

export interface PlazaDisponible {
  plaza: PlazaMapa;
  preventa: boolean;
  /** «Nueva · preventa» o «29 disponibles». */
  etiqueta: string;
}

/** Las plazas con más locales por colocar; las de preventa se marcan como nuevas. */
export function masDisponibilidad(plazas: readonly PlazaMapa[]): PlazaDisponible[] {
  return ordenarPlazasMapa(soloConDisponibilidad(plazas), "DISPONIBLES")
    .slice(0, PLAZAS_CON_MAS_DISPONIBILIDAD)
    .map((plaza) => {
      const preventa = plaza.plaza.estatus === "PREVENTA";
      return {
        plaza,
        preventa,
        etiqueta: preventa
          ? "Nueva · preventa"
          : formatCantidad(plaza.porColocar, "disponible", "disponibles"),
      };
    });
}

export interface KpisPanorama extends KpisMapa {
  locales: number;
  /** Rentas y recargos emitidos este mes en las plazas a la vista. */
  facturadoDelMes: number;
  /** Lo cobrado de las rentas del mes ya exigibles; `null` sin ninguna. */
  cobradoAlDia: number | null;
  /** Contratos vigentes que vencen en 90 días o menos (o ya vencieron). */
  contratosPorVencer: number;
}

/**
 * El panorama de la cabecera sobre las plazas a la vista: plazas, locales,
 * ocupación, por colocar, la cobranza de rentas del mes y los contratos por
 * vencer.
 */
export function kpisPanorama(
  plazas: readonly PlazaMapa[],
  contratos: readonly ContratoRenta[],
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): KpisPanorama {
  const locales = plazas.flatMap((p) => p.locales);
  const ids = new Set(locales.map((local) => local.id));
  const rentas = cuentasDeRentaDeLocales(
    cuentas,
    contratos.filter((contrato) => ids.has(contrato.localId)),
  );
  return {
    ...kpisMapa(plazas),
    locales: locales.length,
    facturadoDelMes: facturadoDelMes(rentas, hoy),
    cobradoAlDia: cobradoAlDia(rentas, hoy),
    contratosPorVencer: proximosVencimientos(locales, contratos, hoy).length,
  };
}
