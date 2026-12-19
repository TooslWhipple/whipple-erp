import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { OrdenCompra, Recepcion } from "./tipos";

/*
 * Costeo de una recepción con gastos prorrateados (decisión 10 del sub-plan
 * 10b; regla de `allocateExpenses` de FolySoft): los gastos se reparten entre
 * las líneas recibidas en proporción a su costo total y los centavos sobrantes
 * van a la última. Es un dato de la recepción: no cambia el kardex, la cuenta
 * por pagar ni la orden.
 */

export type ConceptoDeGasto = "FLETE" | "ADUANA" | "SEGURO" | "MANIOBRAS" | "OTRO";

export const CONCEPTOS_DE_GASTO: readonly ConceptoDeGasto[] = [
  "FLETE",
  "ADUANA",
  "SEGURO",
  "MANIOBRAS",
  "OTRO",
];

export const ETIQUETA_CONCEPTO_GASTO: Record<ConceptoDeGasto, string> = {
  FLETE: "Flete",
  ADUANA: "Aduana",
  SEGURO: "Seguro",
  MANIOBRAS: "Maniobras",
  OTRO: "Otro",
};

/** Un gasto de la recepción, en MXN sin IVA. */
export interface GastoDeCosteo {
  concepto: ConceptoDeGasto;
  importe: number;
}

/** Al menos un gasto, cada uno con concepto e importe mayor que cero; devuelve los importes al centavo. */
export function validarGastos(gastos: readonly GastoDeCosteo[]): GastoDeCosteo[] {
  if (gastos.length === 0) {
    throw new ErrorDeNegocio("Captura al menos un gasto para costear la recepción.");
  }
  return gastos.map((gasto) => {
    if (!CONCEPTOS_DE_GASTO.includes(gasto.concepto)) {
      throw new ErrorDeNegocio("Elige el concepto de cada gasto.");
    }
    if (!Number.isFinite(gasto.importe) || gasto.importe <= 0) {
      throw new ErrorDeNegocio(
        `El importe de ${ETIQUETA_CONCEPTO_GASTO[gasto.concepto].toLowerCase()} debe ser mayor que cero.`,
      );
    }
    return { concepto: gasto.concepto, importe: redondearCentavos(gasto.importe) };
  });
}

/**
 * Reparte `total` entre las líneas en proporción a su costo total; si ninguna
 * tiene costo, en partes iguales. Los centavos sobrantes van a la última, así
 * que la suma es exacta.
 */
export function prorratearGastos(
  costosTotales: readonly number[],
  total: number,
): number[] {
  if (costosTotales.length === 0) {
    return [];
  }
  const base = sumar(costosTotales.map((c) => (Number.isFinite(c) && c > 0 ? c : 0)));
  let asignado = 0;
  return costosTotales.map((costo, i) => {
    if (i === costosTotales.length - 1) {
      return redondearCentavos(total - asignado);
    }
    const parte =
      base > 0
        ? redondearCentavos((total * (costo > 0 ? costo : 0)) / base)
        : redondearCentavos(total / costosTotales.length);
    asignado = redondearCentavos(asignado + parte);
    return parte;
  });
}

/** Una línea recibida con su costo de la orden, el gasto que le toca y su costo final. */
export interface LineaDeCosteo {
  partidaId: string;
  descripcion: string;
  cantidad: number;
  /** Costo unitario de la orden, sin IVA. */
  costoOrden: number;
  /** La parte de los gastos que le toca a la línea. */
  gasto: number;
  /** Costo de la orden más el gasto de la línea entre sus piezas, al centavo. */
  costoFinal: number;
}

export interface CosteoDeRecepcion {
  lineas: LineaDeCosteo[];
  /** Lo recibido al costo de la orden. */
  subtotalOrden: number;
  totalGastos: number;
  /** Lo recibido más los gastos. */
  totalFinal: number;
}

/** El costeo de una recepción: el reparto de los gastos entre sus líneas recibidas. */
export function costeoDeRecepcion(
  orden: Pick<OrdenCompra, "partidas">,
  recepcion: Pick<Recepcion, "lineas">,
  gastos: readonly GastoDeCosteo[],
): CosteoDeRecepcion {
  const validos = validarGastos(gastos);
  const recibidas = recepcion.lineas
    .filter((linea) => linea.cantidad > 0)
    .map((linea) => {
      const partida = orden.partidas.find((p) => p.id === linea.partidaId);
      if (!partida) {
        throw new ErrorDeNegocio("La recepción trae una partida que no es de la orden.");
      }
      return { linea, partida };
    });
  if (recibidas.length === 0) {
    throw new ErrorDeNegocio("La recepción no trae piezas recibidas que costear.");
  }
  const totalGastos = sumar(validos.map((g) => g.importe));
  const reparto = prorratearGastos(
    recibidas.map(({ linea, partida }) => linea.cantidad * partida.costoUnitario),
    totalGastos,
  );
  const lineas = recibidas.map(({ linea, partida }, i): LineaDeCosteo => ({
    partidaId: partida.id,
    descripcion: partida.descripcion,
    cantidad: linea.cantidad,
    costoOrden: partida.costoUnitario,
    gasto: reparto[i],
    costoFinal: redondearCentavos(partida.costoUnitario + reparto[i] / linea.cantidad),
  }));
  const subtotalOrden = sumar(lineas.map((l) => l.cantidad * l.costoOrden));
  return {
    lineas,
    subtotalOrden,
    totalGastos,
    totalFinal: sumar([subtotalOrden, totalGastos]),
  };
}
