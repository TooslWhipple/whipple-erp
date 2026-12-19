import type { TonoChip } from "@/components/shared";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  ContratoRenta,
  EstatusLocal,
  EstatusPlaza,
  Giro,
  Local,
  Plaza,
} from "./tipos";

/** Un contrato vigente que termina en estos días o menos está por vencer. */
export const DIAS_POR_VENCER = 90;

/** A estos días o menos (o ya vencido) un contrato por vencer es urgente. */
export const DIAS_URGENTE = 30;

/** Valor de los filtros que no acotan (todas las ciudades, todos los estatus). */
export const TODAS = "__todas__";

/** Ciudades con plazas, en orden alfabético. */
export function ciudadesDe(plazas: readonly Pick<Plaza, "ciudad">[]): string[] {
  return [...new Set(plazas.map((p) => p.ciudad))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}

export type RangoOcupacion = "ALTA" | "MEDIA" | "BAJA";

export const RANGOS_OCUPACION: readonly RangoOcupacion[] = ["ALTA", "MEDIA", "BAJA"];

/** Umbrales (fracción de 0 a 1) de los rangos de ocupación. */
export const UMBRAL_ALTA = 0.9;
export const UMBRAL_MEDIA = 0.75;

export const ETIQUETA_RANGO_OCUPACION: Record<RangoOcupacion, string> = {
  ALTA: "Alta",
  MEDIA: "Media",
  BAJA: "Baja",
};

export const TONO_RANGO_OCUPACION: Record<RangoOcupacion, TonoChip> = {
  ALTA: "verde",
  MEDIA: "ambar",
  BAJA: "rojo",
};

export const ETIQUETA_ESTATUS_PLAZA: Record<EstatusPlaza, string> = {
  EN_OPERACION: "En operación",
  PREVENTA: "Preventa",
};

export const TONO_ESTATUS_PLAZA: Record<EstatusPlaza, TonoChip> = {
  EN_OPERACION: "verde",
  PREVENTA: "morado",
};

export const ETIQUETA_ESTATUS_LOCAL: Record<EstatusLocal, string> = {
  DISPONIBLE: "Disponible",
  OCUPADO: "Ocupado",
  EN_COTIZACION: "En cotización",
  PREVENTA: "Preventa",
};

export const GIROS = [
  "alimentos",
  "bienestar",
  "moda",
  "salud",
  "servicios",
] as const satisfies readonly Giro[];

export const ETIQUETA_GIRO: Record<Giro, string> = {
  alimentos: "Alimentos",
  bienestar: "Bienestar",
  moda: "Moda",
  salud: "Salud",
  servicios: "Servicios",
};

/** Fracción de locales ocupados (de 0 a 1); cero sin locales. */
export function ocupacion(locales: readonly Pick<Local, "estatus">[]): number {
  if (locales.length === 0) return 0;
  return locales.filter((l) => l.estatus === "OCUPADO").length / locales.length;
}

/** Ocupación de un conjunto de plazas: ocupados entre los locales de las plazas en operación. */
export function ocupacionDeConjunto(
  plazas: readonly Pick<Plaza, "id" | "estatus">[],
  locales: readonly Pick<Local, "plazaId" | "estatus">[],
): number {
  const enOperacion = new Set(
    plazas.filter((p) => p.estatus === "EN_OPERACION").map((p) => p.id),
  );
  return ocupacion(locales.filter((l) => enOperacion.has(l.plazaId)));
}

export function rangoOcupacion(fraccion: number): RangoOcupacion {
  if (fraccion >= UMBRAL_ALTA) return "ALTA";
  if (fraccion >= UMBRAL_MEDIA) return "MEDIA";
  return "BAJA";
}

/** Rango de una plaza; una plaza en preventa aún no tiene ocupación que clasificar. */
export function rangoDePlaza(
  plaza: Pick<Plaza, "estatus">,
  locales: readonly Pick<Local, "estatus">[],
): RangoOcupacion | null {
  return plaza.estatus === "PREVENTA" ? null : rangoOcupacion(ocupacion(locales));
}

export function localesDisponibles(locales: readonly Pick<Local, "estatus">[]): number {
  return locales.filter((l) => l.estatus === "DISPONIBLE").length;
}

/** Locales por colocar: los disponibles más los de preventa. */
export function localesPorColocar(locales: readonly Pick<Local, "estatus">[]): number {
  return locales.filter((l) => l.estatus === "DISPONIBLE" || l.estatus === "PREVENTA")
    .length;
}

/** Contratos agrupados por local. */
export function contratosPorLocal(
  contratos: readonly ContratoRenta[],
): Map<string, ContratoRenta[]> {
  const porLocal = new Map<string, ContratoRenta[]>();
  for (const contrato of contratos) {
    const lista = porLocal.get(contrato.localId);
    if (lista) lista.push(contrato);
    else porLocal.set(contrato.localId, [contrato]);
  }
  return porLocal;
}

function esVigente(contrato: ContratoRenta, hoy: FechaISO): boolean {
  return contrato.estado === "VIGENTE" && contrato.inicio <= hoy;
}

/**
 * Contrato vigente de un local: estado `VIGENTE` e `inicio <= hoy`. Su `fin` puede
 * haber pasado (un contrato vencido sigue siendo el vigente). Si hubiera varios,
 * el que empezó más tarde.
 */
export function contratoVigenteDe(
  localId: string,
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): ContratoRenta | undefined {
  return contratos
    .filter((c) => c.localId === localId && esVigente(c, hoy))
    .toSorted((a, b) => a.inicio.localeCompare(b.inicio))
    .at(-1);
}

/**
 * El contrato está vigente y termina en `DIAS_POR_VENCER` días o menos (o ya
 * terminó), y su local no tiene otro contrato `EN_FIRMA` o `VIGENTE` que
 * empiece después (una renovación).
 */
export function contratoPorVencer(
  contrato: ContratoRenta,
  contratosDelLocal: readonly ContratoRenta[],
  hoy: FechaISO,
): boolean {
  if (!esVigente(contrato, hoy) || diasEntre(hoy, contrato.fin) > DIAS_POR_VENCER) {
    return false;
  }
  return !contratosDelLocal.some(
    (otro) =>
      otro.id !== contrato.id &&
      otro.localId === contrato.localId &&
      (otro.estado === "EN_FIRMA" || otro.estado === "VIGENTE") &&
      otro.inicio > contrato.inicio,
  );
}

/** Estado visual de un local en el plano. */
export type CategoriaLocal =
  "DISPONIBLE" | "RENTADO" | "POR_VENCER" | "EN_COTIZACION" | "PREVENTA";

/** Orden de la leyenda. */
export const CATEGORIAS_LOCAL: readonly CategoriaLocal[] = [
  "DISPONIBLE",
  "RENTADO",
  "POR_VENCER",
  "EN_COTIZACION",
  "PREVENTA",
];

export const ETIQUETA_CATEGORIA: Record<CategoriaLocal, string> = {
  DISPONIBLE: "Disponible",
  RENTADO: "Rentado",
  POR_VENCER: "Por vencer o vencido",
  EN_COTIZACION: "En cotización",
  PREVENTA: "Preventa",
};

export const TONO_CATEGORIA: Record<CategoriaLocal, TonoChip> = {
  DISPONIBLE: "verde",
  RENTADO: "azul",
  POR_VENCER: "ambar",
  EN_COTIZACION: "morado",
  PREVENTA: "neutro",
};

/** Categoría del local: un ocupado cuyo contrato vigente vence en 90 días o menos (o ya venció) sale por vencer. */
export function categoriaLocal(
  local: Pick<Local, "id" | "estatus">,
  contratosDelLocal: readonly ContratoRenta[],
  hoy: FechaISO,
): CategoriaLocal {
  switch (local.estatus) {
    case "DISPONIBLE":
      return "DISPONIBLE";
    case "EN_COTIZACION":
      return "EN_COTIZACION";
    case "PREVENTA":
      return "PREVENTA";
    case "OCUPADO": {
      const vigente = contratoVigenteDe(local.id, contratosDelLocal, hoy);
      return vigente && contratoPorVencer(vigente, contratosDelLocal, hoy)
        ? "POR_VENCER"
        : "RENTADO";
    }
  }
}

export interface ResumenPlaza {
  total: number;
  rentados: number;
  /** Fracción de locales rentados (de 0 a 1). */
  ocupacion: number;
  /** `null` en preventa. */
  rango: RangoOcupacion | null;
  disponibles: number;
  porColocar: number;
  enCotizacion: number;
  porVencer: number;
  /** Renta mensual por m² de los locales con contrato vigente; cero sin ellos. */
  rentaPromedioM2: number;
}

/** Resumen de los locales de una plaza (`locales` y `contratos` ya son de esa plaza). */
export function resumirPlaza(
  plaza: Pick<Plaza, "estatus">,
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): ResumenPlaza {
  const porLocal = contratosPorLocal(contratos);
  let m2 = 0;
  let renta = 0;
  let porVencer = 0;
  for (const local of locales) {
    const delLocal = porLocal.get(local.id) ?? [];
    const vigente = contratoVigenteDe(local.id, delLocal, hoy);
    if (local.estatus === "OCUPADO" && vigente) {
      m2 += local.areaM2;
      renta += vigente.rentaMensual;
    }
    if (categoriaLocal(local, delLocal, hoy) === "POR_VENCER") porVencer += 1;
  }
  return {
    total: locales.length,
    rentados: locales.filter((l) => l.estatus === "OCUPADO").length,
    ocupacion: ocupacion(locales),
    rango: rangoDePlaza(plaza, locales),
    disponibles: localesDisponibles(locales),
    porColocar: localesPorColocar(locales),
    enCotizacion: locales.filter((l) => l.estatus === "EN_COTIZACION").length,
    porVencer,
    rentaPromedioM2: m2 === 0 ? 0 : renta / m2,
  };
}

export interface Vencimiento {
  contrato: ContratoRenta;
  local: Local;
  /** Días que faltan; negativo si ya venció. */
  dias: number;
}

/** Contratos por vencer (o vencidos) de los locales dados, del más próximo al más lejano. */
export function proximosVencimientos(
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  hoy: FechaISO,
): Vencimiento[] {
  const porLocal = contratosPorLocal(contratos);
  return locales
    .flatMap((local) => {
      const delLocal = porLocal.get(local.id) ?? [];
      return delLocal
        .filter((contrato) => contratoPorVencer(contrato, delLocal, hoy))
        .map((contrato) => ({ contrato, local, dias: diasEntre(hoy, contrato.fin) }));
    })
    .sort((a, b) => a.dias - b.dias || a.local.codigo.localeCompare(b.local.codigo));
}
