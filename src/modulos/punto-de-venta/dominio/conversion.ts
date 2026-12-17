import type { Unidad } from "@/modulos/catalogos";
import { redondearCantidad } from "@/modulos/inventario";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";

import type { PesoDeProducto } from "./tipos";

/*
 * Mostrador con báscula (decisiones 10 y 11 del sub-plan 14; diseño propio,
 * por validar con Allan). La «pieza» es una unidad de venta del producto: en
 * un producto en kilos es el kilo y en uno en metros, el metro. La pieza es
 * el puente de toda conversión. La báscula es simulada y determinista.
 */

/** Las unidades entre las que convierte el mostrador. */
export type UnidadDeMostrador = Extract<Unidad, "PZA" | "KG" | "ML">;

/** Lo que el mostrador sabe de un producto para convertir y pesar. */
export type Equivalencia = Pick<PesoDeProducto, "kgPorPieza" | "metrosPorPieza">;

/** Diferencia de peso que se acepta sin revisar, como fracción. */
export const TOLERANCIA_DE_PESO = 0.01;

/** Desvío máximo de la báscula simulada: mayor que la tolerancia, para poder ver «Revisar peso». */
export const DESVIO_MAXIMO_SIMULADO = 0.015;

export type EstadoDePeso = "DENTRO" | "REVISAR";

export const ETIQUETA_ESTADO_DE_PESO: Readonly<Record<EstadoDePeso, string>> = {
  DENTRO: "Dentro de tolerancia",
  REVISAR: "Revisar peso",
};

const UNIDADES_DE_MOSTRADOR: readonly UnidadDeMostrador[] = ["PZA", "KG", "ML"];

export const ETIQUETA_UNIDAD_DE_MOSTRADOR: Readonly<Record<UnidadDeMostrador, string>> = {
  PZA: "Pieza",
  KG: "Kilo",
  ML: "Metro",
};

/** La unidad del producto como unidad de mostrador, o `undefined` si no convierte (m³, servicio…). */
export function unidadDeMostrador(unidad: Unidad): UnidadDeMostrador | undefined {
  return UNIDADES_DE_MOSTRADOR.find((propia) => propia === unidad);
}

/** Cuánto vale una pieza en la unidad pedida; `undefined` si falta la equivalencia. */
function porPieza(
  unidad: UnidadDeMostrador,
  equivalencia: Equivalencia | undefined,
): number | undefined {
  switch (unidad) {
    case "PZA":
      return 1;
    case "KG":
      return equivalencia?.kgPorPieza;
    case "ML":
      return equivalencia?.metrosPorPieza;
  }
}

/**
 * Convierte `cantidad` de una unidad a otra pasando por piezas. A piezas
 * redondea hacia arriba a enteros; a kilos y metros, a cuatro decimales.
 * Devuelve `undefined` si falta la equivalencia de alguna de las dos.
 */
export function convertirCantidad(
  cantidad: number,
  de: UnidadDeMostrador,
  a: UnidadDeMostrador,
  equivalencia: Equivalencia | undefined,
): number | undefined {
  if (de === a) return cantidad;
  const origen = porPieza(de, equivalencia);
  const destino = porPieza(a, equivalencia);
  if (!origen || !destino) return undefined;
  const convertida = redondearCantidad((cantidad / origen) * destino);
  return a === "PZA" ? Math.ceil(convertida) : convertida;
}

/**
 * Las unidades en que el cliente puede pedir un producto: la suya y las que
 * su equivalencia permite. La pieza solo si el producto se vende por pieza
 * (en un producto en kilos o metros, la pieza es su propia unidad).
 */
export function unidadesDeConversion(
  unidad: Unidad,
  equivalencia: Equivalencia | undefined,
): UnidadDeMostrador[] {
  const propia = unidadDeMostrador(unidad);
  if (propia === undefined) return [];
  return UNIDADES_DE_MOSTRADOR.filter(
    (otra) =>
      otra === propia || (otra !== "PZA" && porPieza(otra, equivalencia) !== undefined),
  );
}

/** Kilos teóricos de las líneas: cantidad por kilos por pieza; las líneas sin peso no suman. */
export function pesoTeorico(
  lineas: readonly { productoId: string; cantidad: number }[],
  pesos: readonly Pick<PesoDeProducto, "productoId" | "kgPorPieza">[],
): number {
  const kgPorProducto = new Map(pesos.map((peso) => [peso.productoId, peso.kgPorPieza]));
  return redondearCantidad(
    lineas.reduce(
      (total, linea) =>
        total + linea.cantidad * (kgPorProducto.get(linea.productoId) ?? 0),
      0,
    ),
  );
}

/**
 * Lectura simulada de la báscula: el teórico con un desvío de hasta
 * `DESVIO_MAXIMO_SIMULADO`, determinista por semilla y número de lectura
 * («Pesar de nuevo» pide la siguiente).
 */
export function pesoRealSimulado(teorico: number, semilla: string, lectura = 0): number {
  const prng = crearPrng(semillaDeTexto(`${semilla}#${lectura}`));
  const desvio = (prng.siguiente() * 2 - 1) * DESVIO_MAXIMO_SIMULADO;
  return redondearCantidad(teorico * (1 + desvio));
}

/** Diferencia del peso real contra el teórico, como fracción del teórico (0 sin teórico). */
export function diferenciaDePeso(teorico: number, real: number): number {
  return teorico > 0 ? (real - teorico) / teorico : 0;
}

export function estadoDePeso(teorico: number, real: number): EstadoDePeso {
  return Math.abs(diferenciaDePeso(teorico, real)) <= TOLERANCIA_DE_PESO
    ? "DENTRO"
    : "REVISAR";
}
