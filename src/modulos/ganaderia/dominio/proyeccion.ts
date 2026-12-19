import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { promedio } from "@/nucleo/numeros";
import type { FechaISO } from "@/nucleo/tipos";

import { consumoDelDia, faseEsperada, precioVigente } from "./alimentacion";
import {
  alcanzaObjetivo,
  ANCHO_DE_BANDA_GDP,
  CONSUMO_NORMAL_POR_FASE,
  costoDeRacion,
  PARAMETROS_POR_CLASE,
} from "./parametros";
import type {
  CicloDeEngorda,
  ClaseDeGanado,
  ConsumoDiario,
  ListaDePrecio,
  Pesaje,
} from "./tipos";

/*
 * Proyección, reimplante y margen (decisión 5 del sub-plan 19, captura
 * p24-1). La curva original crece con la GDP esperada de la clase; al
 * reimplante se recalcula con la GDP real, con su banda. Las fórmulas del
 * margen y su sensibilidad son diseño propio, por validar con Allan.
 */

/** Ciclos cerrados sobre los que se mide la precisión del modelo. */
const CICLOS_DE_PRECISION = 20;

/** Pesos por kilo que sube el precio de venta en la sensibilidad. */
const SENSIBILIDAD_PRECIO_DE_VENTA = 5;

/** Fracción que baja el costo del alimento en la sensibilidad. */
const SENSIBILIDAD_ALIMENTO = 0.05;

const ACCIONES_SI_CAE_EL_MARGEN = [
  "Fórmula más barata equivalente",
  "Adelantar venta",
  "Ajustar proveedor o clase en próximas compras",
] as const;

/** Peso por cabeza con el que arranca la curva: el de trabajo o, si falta, el de jaula. */
export function pesoInicial(
  ciclo: Pick<CicloDeEngorda, "pesoTrabajo" | "pesoJaula">,
): number {
  return ciclo.pesoTrabajo ?? ciclo.pesoJaula;
}

function pesajesDelCiclo(ciclo: CicloDeEngorda, pesajes: readonly Pesaje[]): Pesaje[] {
  return pesajes.filter((p) => p.cicloId === ciclo.id);
}

/** El pesaje de reimplante del ciclo, si lo tiene. */
export function pesajeDeReimplante(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): Pesaje | undefined {
  return pesajesDelCiclo(ciclo, pesajes).find((p) => p.tipo === "REIMPLANTE");
}

/** Peso de la curva original (v1) en un día del ciclo. */
export function pesoOriginal(ciclo: CicloDeEngorda, dia: number): number {
  return pesoInicial(ciclo) + PARAMETROS_POR_CLASE[ciclo.clase].gdpEsperada * dia;
}

/** GDP real al reimplante; `undefined` sin reimplante o si fue en el día 0. */
export function gdpReal(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): number | undefined {
  const reimplante = pesajeDeReimplante(ciclo, pesajes);
  if (!reimplante || reimplante.dia <= 0) return undefined;
  return (reimplante.pesoPromedio - pesoInicial(ciclo)) / reimplante.dia;
}

interface Recalculo {
  dia: number;
  peso: number;
  gdp: number;
}

function recalculo(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): Recalculo | undefined {
  const reimplante = pesajeDeReimplante(ciclo, pesajes);
  const gdp = gdpReal(ciclo, pesajes);
  if (!reimplante || gdp === undefined) return undefined;
  return { dia: reimplante.dia, peso: reimplante.pesoPromedio, gdp };
}

export interface PesoFinalProyectado {
  /** El de la curva vigente: la recalculada si hubo reimplante, si no la original. */
  actual: number;
  /** El de la curva original. */
  antes: number;
  version: 1 | 2;
}

/** Peso final proyectado por cabeza en el último día del ciclo. */
export function pesoFinalProyectado(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): PesoFinalProyectado {
  const antes = pesoOriginal(ciclo, ciclo.diasDelCiclo);
  const v2 = recalculo(ciclo, pesajes);
  if (!v2) return { actual: antes, antes, version: 1 };
  return {
    actual: v2.peso + v2.gdp * (ciclo.diasDelCiclo - v2.dia),
    antes,
    version: 2,
  };
}

/** Una fila de la curva: las claves ausentes no se dibujan. */
export type FilaDeCurva = {
  dia: number;
  original: number;
  real?: number;
  recalculada?: number;
  bandaMinima?: number;
  bandaMaxima?: number;
};

/** Los puntos reales por día: el inicial en el día 0 y, por día, el último pesaje registrado. */
function puntosReales(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): [number, number][] {
  const porDia = new Map<number, number>([[0, pesoInicial(ciclo)]]);
  for (const pesaje of pesajesDelCiclo(ciclo, pesajes)) {
    if (pesaje.dia >= 0 && pesaje.dia <= ciclo.diasDelCiclo) {
      porDia.set(pesaje.dia, pesaje.pesoPromedio);
    }
  }
  return [...porDia.entries()].sort((a, b) => a[0] - b[0]);
}

/**
 * Una fila por día, de 0 al último del ciclo. La real va del día 0 al último
 * pesaje, interpolada en línea recta entre pesajes; la recalculada y su banda,
 * desde el reimplante.
 */
export function serieDeCurva(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
): FilaDeCurva[] {
  const puntos = puntosReales(ciclo, pesajes);
  const ultimoReal = puntos[puntos.length - 1][0];
  const v2 = recalculo(ciclo, pesajes);
  const filas: FilaDeCurva[] = [];
  let tramo = 0;
  for (let dia = 0; dia <= ciclo.diasDelCiclo; dia += 1) {
    const fila: FilaDeCurva = { dia, original: pesoOriginal(ciclo, dia) };
    if (dia <= ultimoReal) {
      while (tramo < puntos.length - 1 && puntos[tramo + 1][0] <= dia) tramo += 1;
      const [diaA, pesoA] = puntos[tramo];
      if (dia === diaA) {
        fila.real = pesoA;
      } else {
        const [diaB, pesoB] = puntos[tramo + 1];
        fila.real = pesoA + ((pesoB - pesoA) * (dia - diaA)) / (diaB - diaA);
      }
    }
    if (v2 && dia >= v2.dia) {
      const transcurridos = dia - v2.dia;
      fila.recalculada = v2.peso + v2.gdp * transcurridos;
      fila.bandaMinima = v2.peso + (v2.gdp - ANCHO_DE_BANDA_GDP) * transcurridos;
      fila.bandaMaxima = v2.peso + (v2.gdp + ANCHO_DE_BANDA_GDP) * transcurridos;
    }
    filas.push(fila);
  }
  return filas;
}

/** Valores sueltos del margen: los arma un ciclo vivo o un escenario simulado (19b). */
export interface EntradaDeMargen {
  cabezas: number;
  /** Las que llegan a venta; sin valor, todas. */
  cabezasVendidas?: number;
  /** Kilos por cabeza al vender. */
  pesoFinal: number;
  precioVenta: number;
  /** Kilos por cabeza pagados en origen. */
  pesoOrigen: number;
  precioCompra: number;
  consumoPorCabezaDia: number;
  dias: number;
  /** Costo por kilo de la ración. */
  costoRacion: number;
}

export interface Margen {
  /** Fracción de la utilidad sobre el ingreso; cero si no hay ingreso. */
  margen: number;
  utilidad: number;
  ingreso: number;
  costo: number;
}

/** Margen de un ciclo: (ingreso − compra − alimento) ÷ ingreso. */
export function margenProyectado(e: EntradaDeMargen): Margen {
  const ingreso = (e.cabezasVendidas ?? e.cabezas) * e.pesoFinal * e.precioVenta;
  const compra = e.cabezas * e.pesoOrigen * e.precioCompra;
  const alimento = e.cabezas * e.consumoPorCabezaDia * e.dias * e.costoRacion;
  const costo = compra + alimento;
  const utilidad = ingreso - costo;
  return {
    margen: ingreso > 0 ? utilidad / ingreso : 0,
    utilidad: redondearCentavos(utilidad),
    ingreso: redondearCentavos(ingreso),
    costo: redondearCentavos(costo),
  };
}

/**
 * Consumo promedio por cabeza y día de los días 1 al último del ciclo: el
 * registrado donde lo hay y el normal de la fase esperada donde no.
 */
export function consumoPromedioDelCiclo(
  ciclo: CicloDeEngorda,
  consumos: readonly ConsumoDiario[],
): number {
  let total = 0;
  for (let dia = 1; dia <= ciclo.diasDelCiclo; dia += 1) {
    const registrado = consumoDelDia(ciclo.id, consumos, sumarDias(ciclo.inicio, dia));
    total += registrado
      ? registrado.kgPorCabeza
      : CONSUMO_NORMAL_POR_FASE[faseEsperada(dia)];
  }
  return ciclo.diasDelCiclo > 0 ? total / ciclo.diasDelCiclo : 0;
}

/**
 * La entrada del margen de un ciclo vivo, con el peso final vigente, el precio
 * de venta vigente de su clase y la ración con el maíz vigente. `undefined` si
 * falta alguno de los dos precios: no se inventa un cero.
 */
export function entradaDeMargen(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
  consumos: readonly ConsumoDiario[],
  listas: readonly ListaDePrecio[],
  hoy: FechaISO,
): EntradaDeMargen | undefined {
  const precioVenta = precioVigente(listas, { tipo: "VENTA", clase: ciclo.clase }, hoy);
  const maiz = precioVigente(listas, { tipo: "MAIZ" }, hoy);
  if (precioVenta === undefined || maiz === undefined) return undefined;
  return {
    cabezas: ciclo.cabezas,
    pesoFinal: pesoFinalProyectado(ciclo, pesajes).actual,
    precioVenta,
    pesoOrigen: ciclo.pesoOrigen,
    precioCompra: ciclo.precioCompraPorKilo,
    consumoPorCabezaDia: consumoPromedioDelCiclo(ciclo, consumos),
    dias: ciclo.diasDelCiclo,
    costoRacion: costoDeRacion(maiz),
  };
}

export interface Sensibilidad {
  /** Cambio del margen, en fracción, si el precio de venta sube 5 $/kg. */
  precioVentaMas5: number;
  /** Cambio de la utilidad, en pesos, si el alimento baja 5 %. */
  alimentoMenos5: number;
}

/** Cuánto mueve el margen un mejor precio de venta y cuánto la utilidad un alimento más barato. */
export function sensibilidad(e: EntradaDeMargen): Sensibilidad {
  const base = margenProyectado(e);
  const conPrecio = margenProyectado({
    ...e,
    precioVenta: e.precioVenta + SENSIBILIDAD_PRECIO_DE_VENTA,
  });
  const conAlimento = margenProyectado({
    ...e,
    costoRacion: e.costoRacion * (1 - SENSIBILIDAD_ALIMENTO),
  });
  return {
    precioVentaMas5: conPrecio.margen - base.margen,
    alimentoMenos5: redondearCentavos(conAlimento.utilidad - base.utilidad),
  };
}

/** Tono de un margen: verde si alcanza el objetivo de su clase, ámbar si no. */
export function tonoDeMargen(margen: number, clase: ClaseDeGanado): TonoChip {
  return alcanzaObjetivo(margen, clase) ? "verde" : "ambar";
}

/** Las acciones que se sugieren cuando el margen queda bajo el objetivo de la clase. */
export function accionesSugeridas(margen: number, clase: ClaseDeGanado): string[] {
  return alcanzaObjetivo(margen, clase) ? [] : [...ACCIONES_SI_CAE_EL_MARGEN];
}

/**
 * Desviación media, en fracción, de la curva original contra el peso real del
 * reimplante en los últimos 20 ciclos cerrados que lo tengan; `null` sin ninguno.
 */
export function precisionDelModelo(
  ciclosCerrados: readonly CicloDeEngorda[],
  pesajes: readonly Pesaje[],
): number | null {
  const conReimplante: { ciclo: CicloDeEngorda; reimplante: Pesaje; cierre: FechaISO }[] =
    [];
  for (const ciclo of ciclosCerrados) {
    const reimplante = pesajeDeReimplante(ciclo, pesajes);
    if (ciclo.estado === "CERRADO" && ciclo.cierre && reimplante && reimplante.dia > 0) {
      conReimplante.push({ ciclo, reimplante, cierre: ciclo.cierre.fecha });
    }
  }
  const desviaciones = conReimplante
    .sort((a, b) => (a.cierre < b.cierre ? 1 : a.cierre > b.cierre ? -1 : 0))
    .slice(0, CICLOS_DE_PRECISION)
    .map(({ ciclo, reimplante }) => {
      const esperado = pesoOriginal(ciclo, reimplante.dia);
      return Math.abs(reimplante.pesoPromedio - esperado) / esperado;
    });
  if (desviaciones.length === 0) return null;
  return promedio(desviaciones);
}
