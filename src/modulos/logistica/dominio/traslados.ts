import { redondearCentavos, sumar } from "@/nucleo/dinero";

import { minutosDeTraslado, unDecimal } from "./rutas";
import type { ParametrosDeTraslado } from "./tipos";

/* Costo, gasolina y tiempo en el auto (decisiones 8 a 11). */

/** Minutos de una jornada de trabajo. */
export const JORNADA_MINUTOS = 480;
/** Fracción de la jornada en el auto desde la que se avisa «Demasiado tiempo en el auto». */
export const UMBRAL_TIEMPO_EN_AUTO = 0.35;

export type CamposDeParametros = Pick<
  ParametrosDeTraslado,
  "costoPorKm" | "rendimientoKmPorLitro" | "presupuestoGasolinaMes" | "topeGasolinaMes"
>;

/** Valores por omisión de la ruta del día: $2 por km, 11 km/l, presupuesto $1,500 y tope $1,900. */
export const PARAMETROS_DE_TRASLADO_POR_OMISION: Readonly<CamposDeParametros> = {
  costoPorKm: 2,
  rendimientoKmPorLitro: 11,
  presupuestoGasolinaMes: 1500,
  topeGasolinaMes: 1900,
};

/** Costo de recorrer unos km: km × costo por km, en centavos. */
export function costoDeTraslado(
  km: number,
  parametros: Pick<ParametrosDeTraslado, "costoPorKm">,
): number {
  return redondearCentavos(km * parametros.costoPorKm);
}

/** Litros de gasolina de unos km, a un decimal. */
export function litrosDeTraslado(
  km: number,
  parametros: Pick<ParametrosDeTraslado, "rendimientoKmPorLitro">,
): number {
  return unDecimal(km / parametros.rendimientoKmPorLitro);
}

/** El primer error de los parámetros: el campo que falla y su motivo. */
export interface ErrorDeParametros {
  campo: keyof CamposDeParametros;
  motivo: string;
}

/** Valores mayores que cero y tope igual o mayor que el presupuesto; `null` si son válidos. */
export function validarParametros(
  parametros: CamposDeParametros,
): ErrorDeParametros | null {
  const positivos: readonly [keyof CamposDeParametros, string][] = [
    ["costoPorKm", "El costo por km debe ser mayor que cero."],
    ["rendimientoKmPorLitro", "El rendimiento debe ser mayor que cero."],
    ["presupuestoGasolinaMes", "El presupuesto de gasolina debe ser mayor que cero."],
    ["topeGasolinaMes", "El tope de gasolina debe ser mayor que cero."],
  ];
  for (const [campo, motivo] of positivos) {
    if (!(parametros[campo] > 0)) return { campo, motivo };
  }
  if (parametros.topeGasolinaMes < parametros.presupuestoGasolinaMes) {
    return {
      campo: "topeGasolinaMes",
      motivo: "El tope de gasolina no puede ser menor que el presupuesto.",
    };
  }
  return null;
}

export interface TiempoEnAuto {
  minutos: number;
  /** Parte de la jornada, de 0 en adelante. */
  fraccion: number;
}

/** Minutos de traslado de unos km a la velocidad promedio y su parte de la jornada. */
export function tiempoEnAuto(km: number): TiempoEnAuto {
  const minutos = minutosDeTraslado(km);
  return { minutos, fraccion: minutos / JORNADA_MINUTOS };
}

/** Si el traslado ocupa el umbral de la jornada o más. */
export function alertaTiempoEnAuto(km: number): boolean {
  return tiempoEnAuto(km).fraccion >= UMBRAL_TIEMPO_EN_AUTO;
}

export type EstadoDeGasolina = "DENTRO" | "SOBRE_PRESUPUESTO" | "TOPE_ALCANZADO";

export interface ResumenDeGasolina {
  gastado: number;
  presupuesto: number;
  /** Tope del mes más las gasolinas adicionales autorizadas. */
  topeEfectivo: number;
  /** Lo que queda del tope efectivo (nunca negativo). */
  restante: number;
  /** El restante en km al costo por km. */
  kmRestantes: number;
  /** Costo de los km que faltan hoy. */
  costoQueFalta: number;
  estado: EstadoDeGasolina;
  /** El costo de lo que falta hoy cabe en el restante. */
  teAlcanza: boolean;
}

/**
 * Gasolina del mes: verde dentro del presupuesto, ámbar entre el presupuesto y
 * el tope, rojo con el tope alcanzado o rebasado (decisión 10).
 */
export function resumenDeGasolina(entrada: {
  gastado: number;
  parametros: Pick<
    ParametrosDeTraslado,
    "costoPorKm" | "presupuestoGasolinaMes" | "topeGasolinaMes"
  >;
  kmQueFaltan: number;
  topeExtra: number;
}): ResumenDeGasolina {
  const { gastado, parametros, kmQueFaltan, topeExtra } = entrada;
  const topeEfectivo = sumar([parametros.topeGasolinaMes, topeExtra]);
  const restante = Math.max(0, redondearCentavos(topeEfectivo - gastado));
  const costoQueFalta = costoDeTraslado(kmQueFaltan, parametros);
  const estado: EstadoDeGasolina =
    gastado >= topeEfectivo
      ? "TOPE_ALCANZADO"
      : gastado > parametros.presupuestoGasolinaMes
        ? "SOBRE_PRESUPUESTO"
        : "DENTRO";
  return {
    gastado,
    presupuesto: parametros.presupuestoGasolinaMes,
    topeEfectivo,
    restante,
    kmRestantes: Math.floor(restante / parametros.costoPorKm),
    costoQueFalta,
    estado,
    teAlcanza: costoQueFalta <= restante,
  };
}

/** Venta del día por cada peso de gasolina; `null` sin venta o sin costo. */
export function ventaPorPesoDeGasolina(venta: number, costo: number): number | null {
  if (!(venta > 0) || !(costo > 0)) return null;
  return venta / costo;
}
