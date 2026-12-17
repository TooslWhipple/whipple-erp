import type { TonoChip } from "@/components/shared";
import { aPesos, redondearCentavos, sumar } from "@/nucleo/dinero";
import type { Moneda } from "@/nucleo/tipos";

import type { ConceptoDeCosto, Embarque, LineaDeCosto } from "./tipos";

/*
 * Costo real contra presupuesto por embarque (decisión 9; diseño propio, por
 * validar con Allan). Todo se compara en pesos con `aPesos`, y la desviación
 * se mide solo sobre los conceptos que ya tienen costo real: si no, un
 * embarque con costos por llegar parecería ahorrar.
 */

export const CONCEPTOS_DE_COSTO: readonly ConceptoDeCosto[] = [
  "FLETE_MARITIMO",
  "FLETE_TERRESTRE",
  "SEGURO",
  "AGENTE_ADUANAL",
  "IMPUESTOS_Y_DERECHOS",
  "ALMACENAJE_Y_DEMORAS",
  "MANIOBRAS",
];

export const ETIQUETA_CONCEPTO_DE_COSTO: Record<ConceptoDeCosto, string> = {
  FLETE_MARITIMO: "Flete marítimo",
  FLETE_TERRESTRE: "Flete terrestre",
  SEGURO: "Seguro",
  AGENTE_ADUANAL: "Agente aduanal",
  IMPUESTOS_Y_DERECHOS: "Impuestos y derechos",
  ALMACENAJE_Y_DEMORAS: "Almacenaje y demoras",
  MANIOBRAS: "Maniobras",
};

/** Monedas en que se presupuesta y factura un concepto. */
export const MONEDAS_DE_COSTO: readonly Moneda[] = ["MXN", "USD"];

/** Sobrecosto tolerado antes del rojo: hasta 10% por encima es ámbar. */
export const TOLERANCIA_DE_SOBRECOSTO = 0.1;

export type Semaforo = "VERDE" | "AMBAR" | "ROJO";

export const ETIQUETA_SEMAFORO: Record<Semaforo, string> = {
  VERDE: "Dentro de presupuesto",
  AMBAR: "Sobrecosto tolerable",
  ROJO: "Sobrecosto",
};

export const TONO_SEMAFORO: Record<Semaforo, TonoChip> = {
  VERDE: "verde",
  AMBAR: "ambar",
  ROJO: "rojo",
};

/** Presupuesto y real de la línea en pesos; el real queda sin valor si no se ha capturado. */
export function lineaEnPesos(
  linea: Pick<LineaDeCosto, "moneda" | "tipoCambio" | "presupuesto" | "real">,
): { presupuestoMxn: number; realMxn: number | undefined } {
  return {
    presupuestoMxn: aPesos(linea.presupuesto, linea.moneda, linea.tipoCambio),
    realMxn:
      linea.real === undefined
        ? undefined
        : aPesos(linea.real, linea.moneda, linea.tipoCambio),
  };
}

export interface Desviacion {
  /** Presupuesto de los conceptos que ya tienen real. */
  presupuestoMxn: number;
  realMxn: number;
  /** Real menos presupuesto: positiva si costó más. */
  diferenciaMxn: number;
  /** Diferencia entre presupuesto; sin valor sin reales o con presupuesto 0. */
  fraccion: number | undefined;
  /** Sin valor si ningún concepto trae real. */
  semaforo: Semaforo | undefined;
}

/** Desviación de un conjunto de líneas, solo sobre los conceptos con costo real. */
export function desviacionDeEmbarque(lineas: readonly LineaDeCosto[]): Desviacion {
  const conReal = lineas.map(lineaEnPesos).filter((l) => l.realMxn !== undefined);
  const presupuestoMxn = sumar(conReal.map((l) => l.presupuestoMxn));
  const realMxn = sumar(conReal.map((l) => l.realMxn ?? 0));
  const diferenciaMxn = redondearCentavos(realMxn - presupuestoMxn);
  if (conReal.length === 0) {
    return {
      presupuestoMxn,
      realMxn,
      diferenciaMxn,
      fraccion: undefined,
      semaforo: undefined,
    };
  }
  const fraccion = presupuestoMxn > 0 ? diferenciaMxn / presupuestoMxn : undefined;
  let semaforo: Semaforo;
  if (diferenciaMxn <= 0) {
    semaforo = "VERDE";
  } else if (
    presupuestoMxn > 0 &&
    diferenciaMxn <= redondearCentavos(presupuestoMxn * TOLERANCIA_DE_SOBRECOSTO)
  ) {
    semaforo = "AMBAR";
  } else {
    semaforo = "ROJO";
  }
  return { presupuestoMxn, realMxn, diferenciaMxn, fraccion, semaforo };
}

export interface ResumenDeCostos {
  embarque: Embarque;
  lineas: LineaDeCosto[];
  /** Presupuesto de todos sus conceptos, en pesos. */
  presupuestoTotalMxn: number;
  /** Lo que ya se facturó, en pesos. */
  realParcialMxn: number;
  desviacion: Desviacion;
  /** Conceptos presupuestados que aún no traen costo real. */
  conceptosSinReal: number;
}

/** Una fila por embarque con sus líneas de costo. */
export function resumenDeCostos(
  embarques: readonly Embarque[],
  lineas: readonly LineaDeCosto[],
): ResumenDeCostos[] {
  return embarques.map((embarque) => {
    const propias = lineas.filter((l) => l.embarqueId === embarque.id);
    const enPesos = propias.map(lineaEnPesos);
    return {
      embarque,
      lineas: propias,
      presupuestoTotalMxn: sumar(enPesos.map((l) => l.presupuestoMxn)),
      realParcialMxn: sumar(enPesos.map((l) => l.realMxn ?? 0)),
      desviacion: desviacionDeEmbarque(propias),
      conceptosSinReal: propias.filter((l) => l.real === undefined).length,
    };
  });
}

export interface TotalesDeCostos {
  presupuestoMxn: number;
  realMxn: number;
  /** De la desviación de todas las líneas: solo conceptos con real. */
  diferenciaMxn: number;
  fraccion: number | undefined;
  embarquesEnRojo: number;
}

/** Las tarjetas de la pantalla de costos, sobre las líneas de los embarques dados. */
export function totalesDeCostos(
  embarques: readonly Embarque[],
  lineas: readonly LineaDeCosto[],
): TotalesDeCostos {
  const ids = new Set(embarques.map((e) => e.id));
  const propias = lineas.filter((l) => ids.has(l.embarqueId));
  const enPesos = propias.map(lineaEnPesos);
  const desviacion = desviacionDeEmbarque(propias);
  return {
    presupuestoMxn: sumar(enPesos.map((l) => l.presupuestoMxn)),
    realMxn: desviacion.realMxn,
    diferenciaMxn: desviacion.diferenciaMxn,
    fraccion: desviacion.fraccion,
    embarquesEnRojo: resumenDeCostos(embarques, propias).filter(
      (r) => r.desviacion.semaforo === "ROJO",
    ).length,
  };
}

export interface ErrorDeLinea {
  campo: "presupuesto" | "real" | "tipoCambio";
  motivo: string;
}

/** Montos no negativos, tipo de cambio mayor que cero y 1 en pesos; `null` si es válida. */
export function validarLinea(
  linea: Pick<LineaDeCosto, "moneda" | "tipoCambio" | "presupuesto" | "real">,
): ErrorDeLinea | null {
  if (!Number.isFinite(linea.presupuesto) || linea.presupuesto < 0) {
    return { campo: "presupuesto", motivo: "El presupuesto no puede ser negativo." };
  }
  if (linea.real !== undefined && (!Number.isFinite(linea.real) || linea.real < 0)) {
    return { campo: "real", motivo: "El costo real no puede ser negativo." };
  }
  if (!Number.isFinite(linea.tipoCambio) || linea.tipoCambio <= 0) {
    return { campo: "tipoCambio", motivo: "El tipo de cambio debe ser mayor que cero." };
  }
  if (linea.moneda === "MXN" && linea.tipoCambio !== 1) {
    return { campo: "tipoCambio", motivo: "Una línea en pesos lleva tipo de cambio 1." };
  }
  return null;
}
