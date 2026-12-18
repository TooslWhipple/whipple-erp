import { redondearCentavos } from "@/nucleo/dinero";
import { sumarMeses } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import { promedio } from "@/nucleo/numeros";
import type { FechaISO } from "@/nucleo/tipos";

import { precioVigente } from "./alimentacion";
import {
  CLASE_POR_ZONA,
  consumoNormalPonderado,
  costoDeRacion,
  DIAS_DEL_CICLO_ESTANDAR,
  mermaDePeso,
  PARAMETROS_POR_CLASE,
  TOLERANCIA_DE_MERMA,
  toleranciaDeMerma,
} from "./parametros";
import { margenProyectado, type EntradaDeMargen } from "./proyeccion";
import type {
  CicloDeEngorda,
  ClaseDeGanado,
  ListaDePrecio,
  ProveedorDeGanado,
} from "./tipos";

/*
 * Simulador de compra (decisiones 2 y 3 del sub-plan 19b, captura p24-3). Es
 * puro: no guarda nada. La clase sale de la zona del proveedor, la merma de
 * su historial (o el de su zona) y el margen con `margenProyectado` del 19
 * sobre un ciclo estándar. El punto de equilibrio es diseño propio, por
 * validar con Allan.
 */

/** Embarques del proveedor que forman su precio de referencia y su merma propia. */
const CICLOS_DE_REFERENCIA = 5;

/** Antigüedad máxima, en meses, de un embarque que cuenta para el precio de referencia. */
export const MESES_DE_REFERENCIA = 6;

/** Embarques propios a partir de los cuales la merma es la del proveedor y no la de su zona. */
export const MINIMO_PARA_MERMA_PROPIA = 3;

/** Del más reciente al más antiguo por fecha de inicio. */
function porInicioDescendente(a: CicloDeEngorda, b: CicloDeEngorda): number {
  return a.inicio < b.inicio ? 1 : a.inicio > b.inicio ? -1 : 0;
}

function ultimos(ciclos: readonly CicloDeEngorda[]): CicloDeEngorda[] {
  return [...ciclos].sort(porInicioDescendente).slice(0, CICLOS_DE_REFERENCIA);
}

export interface PrecioDeReferencia {
  minimo: number;
  promedio: number;
  maximo: number;
  /** Embarques con los que se calculó. */
  embarques: number;
}

/**
 * Mínimo, promedio y máximo del precio de compra de los últimos 5 embarques
 * del proveedor (abiertos o cerrados) que empezaron en los últimos 6 meses;
 * `undefined` sin ninguno.
 */
export function precioDeReferencia(
  ciclos: readonly CicloDeEngorda[],
  proveedorId: string,
  hoy: FechaISO,
): PrecioDeReferencia | undefined {
  const desde = sumarMeses(hoy, -MESES_DE_REFERENCIA);
  const recientes = ultimos(
    ciclos.filter(
      (c) => c.proveedorId === proveedorId && c.inicio >= desde && c.inicio <= hoy,
    ),
  );
  if (recientes.length === 0) return undefined;
  const precios = recientes.map((c) => c.precioCompraPorKilo);
  return {
    minimo: Math.min(...precios),
    promedio: promedio(precios),
    maximo: Math.max(...precios),
    embarques: recientes.length,
  };
}

/** Encabezado del precio de referencia: dice los embarques realmente usados. */
export function etiquetaDeReferencia(embarques: number): string {
  if (embarques === 1) return "$/kg último embarque";
  return `$/kg últimos ${formatCantidad(embarques, "embarque", "embarques")}`;
}

export type OrigenDeMerma = "proveedor" | "zona";

export interface MermaEsperada {
  /** Fracción del peso de origen que se pierde en ruta. */
  merma: number;
  origen: OrigenDeMerma;
  /** Embarques promediados. */
  embarques: number;
}

function mermaPromedio(ciclos: readonly CicloDeEngorda[]): number {
  return promedio(ciclos.map((c) => mermaDePeso(c.pesoOrigen, c.pesoJaula)));
}

/**
 * Merma esperada de un proveedor: el promedio de sus últimos 5 embarques si
 * tiene al menos 3; si no, el de los últimos 5 de su zona; `undefined` si su
 * zona no tiene ninguno.
 */
export function mermaEsperada(
  ciclos: readonly CicloDeEngorda[],
  proveedor: Pick<ProveedorDeGanado, "id" | "zona">,
): MermaEsperada | undefined {
  const propios = ultimos(ciclos.filter((c) => c.proveedorId === proveedor.id));
  if (propios.length >= MINIMO_PARA_MERMA_PROPIA) {
    return {
      merma: mermaPromedio(propios),
      origen: "proveedor",
      embarques: propios.length,
    };
  }
  const deLaZona = ultimos(ciclos.filter((c) => c.zona === proveedor.zona));
  if (deLaZona.length === 0) return undefined;
  return { merma: mermaPromedio(deLaZona), origen: "zona", embarques: deLaZona.length };
}

export interface EntradaDeSimulacion {
  proveedor: Pick<ProveedorDeGanado, "id" | "zona">;
  cabezas: number;
  /** Kilos por cabeza en origen. */
  pesoOrigen: number;
  /** Precio ofrecido por kilo en origen. */
  precioOfrecido: number;
  horasEnRuta: number;
  ciclos: readonly CicloDeEngorda[];
  listas: readonly ListaDePrecio[];
  hoy: FechaISO;
}

export interface ResultadoDeSimulacion {
  clase: ClaseDeGanado;
  /** Merma con la que se calculó, en fracción. */
  merma: number;
  /** De dónde salió la merma; `undefined` si es la supuesta. */
  origenDeMerma?: OrigenDeMerma;
  /** Si no hubo historial y se supuso la tolerancia base. */
  mermaSupuesta: boolean;
  /** Merma tolerada con las horas en ruta. */
  tolerancia: number;
  dentroDeTolerancia: boolean;
  /** Kilos por cabeza al llegar. */
  pesoLlegado: number;
  /** Lo que cuesta cada kilo que llega. */
  costoPorKiloLlegado: number;
  /** La entrada del margen del escenario (sirve a la sensibilidad). */
  entrada: EntradaDeMargen;
  /** Margen esperado con merma, en fracción. */
  margen: number;
  utilidad: number;
  /** Precio máximo por kilo de origen sin perder dinero, sin redondear. */
  puntoDeEquilibrio: number;
  /** Si el precio ofrecido pasa el punto de equilibrio, comparados a centavos. */
  pasaDelEquilibrio: boolean;
}

/**
 * El escenario de compra (decisión 3): un ciclo estándar con la merma
 * esperada, la GDP de la clase, el consumo normal ponderado y los precios
 * vigentes. `undefined` si falta el precio de venta de la clase o el del maíz.
 */
export function simularCompra(
  entrada: EntradaDeSimulacion,
): ResultadoDeSimulacion | undefined {
  const { proveedor, cabezas, pesoOrigen, precioOfrecido, horasEnRuta, hoy } = entrada;
  const clase = CLASE_POR_ZONA[proveedor.zona];
  const precioVenta = precioVigente(entrada.listas, { tipo: "VENTA", clase }, hoy);
  const maiz = precioVigente(entrada.listas, { tipo: "MAIZ" }, hoy);
  if (precioVenta === undefined || maiz === undefined) return undefined;

  const esperada = mermaEsperada(entrada.ciclos, proveedor);
  const merma = esperada?.merma ?? TOLERANCIA_DE_MERMA;
  const tolerancia = toleranciaDeMerma(horasEnRuta);
  const pesoLlegado = pesoOrigen * (1 - merma);
  const margen: EntradaDeMargen = {
    cabezas,
    pesoFinal:
      pesoLlegado + PARAMETROS_POR_CLASE[clase].gdpEsperada * DIAS_DEL_CICLO_ESTANDAR,
    precioVenta,
    pesoOrigen,
    precioCompra: precioOfrecido,
    consumoPorCabezaDia: consumoNormalPonderado(DIAS_DEL_CICLO_ESTANDAR),
    dias: DIAS_DEL_CICLO_ESTANDAR,
    costoRacion: costoDeRacion(maiz),
  };
  const resultado = margenProyectado(margen);
  const sinCompra = margenProyectado({ ...margen, precioCompra: 0 });
  const puntoDeEquilibrio = sinCompra.utilidad / (cabezas * pesoOrigen);
  return {
    clase,
    merma,
    origenDeMerma: esperada?.origen,
    mermaSupuesta: esperada === undefined,
    tolerancia,
    dentroDeTolerancia: merma <= tolerancia,
    pesoLlegado,
    costoPorKiloLlegado: precioOfrecido / (1 - merma),
    entrada: margen,
    margen: resultado.margen,
    utilidad: resultado.utilidad,
    puntoDeEquilibrio,
    pasaDelEquilibrio:
      redondearCentavos(precioOfrecido) > redondearCentavos(puntoDeEquilibrio),
  };
}
