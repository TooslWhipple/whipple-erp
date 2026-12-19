import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  CicloDeEngorda,
  ClaseDeGanado,
  FaseDeAlimentacion,
  ZonaDeOrigen,
} from "./tipos";

/*
 * Parámetros de la engorda (decisiones 3 y 4 del sub-plan 19). Lo literal de
 * las capturas p24-1, p24-2 y p25-2 se respeta (GDP 1.5 de la clase B y su
 * banda de 1.4 a 1.6, 10 kg en adaptación, cambio de fórmula a los 14 y a los
 * 60 días, 198 días de ciclo, 14 h en ruta suben la tolerancia a 14.5 %). El
 * resto es diseño propio, por validar con Allan (decisión 58 del paraguas).
 */

export interface ParametrosDeClase {
  /** Ganancia diaria de peso esperada, en kg por día. */
  gdpEsperada: number;
  /** Kilos por cabeza a los que se quiere llegar. */
  pesoObjetivo: number;
  /** Fracción: 0.075 es 7.5 %. */
  margenObjetivo: number;
}

export const PARAMETROS_POR_CLASE: Readonly<Record<ClaseDeGanado, ParametrosDeClase>> = {
  A: { gdpEsperada: 1.6, pesoObjetivo: 560, margenObjetivo: 0.09 },
  B: { gdpEsperada: 1.5, pesoObjetivo: 550, margenObjetivo: 0.075 },
  C: { gdpEsperada: 1.35, pesoObjetivo: 520, margenObjetivo: 0.06 },
};

/** Media anchura de la banda de GDP real, en kg por día (la clase B va de 1.4 a 1.6). */
export const ANCHO_DE_BANDA_GDP = 0.1;

/**
 * Merma de peso en tránsito tolerada con una ruta estándar. No es la merma de
 * `compras` (pedido contra recibido): es el peso que pierde el ganado en el
 * camión, de origen a jaula.
 */
export const TOLERANCIA_DE_MERMA = 0.13;

/** Horas de ruta que cubre la tolerancia base. */
export const HORAS_ESTANDAR_DE_RUTA = 9;

/** Fracción que sube la tolerancia por cada hora de ruta de más. */
export const PUNTOS_POR_HORA_EXTRA = 0.003;

/** Tope de la tolerancia de merma, por largas que sean las horas de ruta. */
export const TOLERANCIA_MAXIMA = 0.145;

/** Consumo normal en kg por cabeza y día de cada fase. */
export const CONSUMO_NORMAL_POR_FASE: Readonly<Record<FaseDeAlimentacion, number>> = {
  ADAPTACION: 10,
  DESARROLLO: 12,
  FINALIZACION: 13,
};

/** Fracción del normal a partir de la cual un día de consumo es atípico. */
export const DESVIO_ATIPICO = 0.15;

/** Días del plan en adaptación, contados desde el ingreso. */
export const DIAS_DE_ADAPTACION = 14;

/** Días del plan en desarrollo, contados desde el cambio a desarrollo. */
export const DIAS_DE_DESARROLLO = 60;

/** Duración estándar de un ciclo de engorda, en días. */
export const DIAS_DEL_CICLO_ESTANDAR = 198;

/** La ración cuesta el precio del maíz de la semana por este factor. */
export const FACTOR_DE_RACION = 1.1;

/** Clase del ganado según la zona de su proveedor (p24-3: «Zona Norte → B»). */
export const CLASE_POR_ZONA: Readonly<Record<ZonaDeOrigen, ClaseDeGanado>> = {
  NORTE: "B",
  CENTRO: "B",
  BAJIO: "C",
};

/** Días que cubre la bitácora de consumo de un ciclo abierto, hoy incluido. */
export const VENTANA_DE_CONSUMO = 14;

export const ETIQUETA_FASE: Readonly<Record<FaseDeAlimentacion, string>> = {
  ADAPTACION: "Adaptación",
  DESARROLLO: "Desarrollo",
  FINALIZACION: "Finalización",
};

export const ETIQUETA_ZONA: Readonly<Record<ZonaDeOrigen, string>> = {
  NORTE: "Norte",
  CENTRO: "Centro",
  BAJIO: "Bajío",
};

/** Merma de peso en tránsito como fracción del peso de origen: 300 y 256 dan 0.1467. */
export function mermaDePeso(origen: number, llegada: number): number {
  return origen > 0 ? (origen - llegada) / origen : 0;
}

/** Merma tolerada según las horas en ruta: la base hasta 9 h y 0.3 puntos por hora extra, con tope. */
export function toleranciaDeMerma(horas: number): number {
  const extra = Math.max(0, horas - HORAS_ESTANDAR_DE_RUTA) * PUNTOS_POR_HORA_EXTRA;
  return Math.min(TOLERANCIA_MAXIMA, TOLERANCIA_DE_MERMA + extra);
}

/** Costo por kilo de la ración con el precio del maíz de la semana. */
export function costoDeRacion(precioMaiz: number): number {
  return precioMaiz * FACTOR_DE_RACION;
}

/** Si un margen (fracción) alcanza el objetivo de su clase. */
export function alcanzaObjetivo(margen: number, clase: ClaseDeGanado): boolean {
  return margen >= PARAMETROS_POR_CLASE[clase].margenObjetivo;
}

/**
 * Consumo normal promedio de un ciclo de `dias` días (del 1 al último),
 * ponderado por los días que pasa en cada fase según el plan.
 */
export function consumoNormalPonderado(dias: number): number {
  if (dias <= 0) {
    return CONSUMO_NORMAL_POR_FASE.ADAPTACION;
  }
  const adaptacion = Math.min(dias, DIAS_DE_ADAPTACION);
  const desarrollo = Math.min(Math.max(dias - DIAS_DE_ADAPTACION, 0), DIAS_DE_DESARROLLO);
  const finalizacion = Math.max(dias - DIAS_DE_ADAPTACION - DIAS_DE_DESARROLLO, 0);
  return (
    (adaptacion * CONSUMO_NORMAL_POR_FASE.ADAPTACION +
      desarrollo * CONSUMO_NORMAL_POR_FASE.DESARROLLO +
      finalizacion * CONSUMO_NORMAL_POR_FASE.FINALIZACION) /
    dias
  );
}

/** Día del ciclo en `hoy`: 0 el del ingreso, y nunca más que el último día del ciclo. */
export function diaDelCiclo(
  ciclo: Pick<CicloDeEngorda, "inicio" | "diasDelCiclo">,
  hoy: FechaISO,
): number {
  return Math.min(ciclo.diasDelCiclo, Math.max(0, diasEntre(ciclo.inicio, hoy)));
}
