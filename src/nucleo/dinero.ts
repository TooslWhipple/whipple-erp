import type { Moneda } from "./tipos";

/** Tasa general del IVA en México, como fracción. */
export const TASA_IVA = 0.16;

/** Redondea a centavos, a la mitad lejos del cero. */
export function redondearCentavos(valor: number): number {
  const signo = valor < 0 ? -1 : 1;
  return (signo * Math.round(Math.abs(valor) * 100 + 1e-8)) / 100;
}

/**
 * Suma de importes con los valores tal cual y un solo redondeo a centavos al
 * final, con la misma regla que `redondearCentavos` (sin el ruido de los flotantes).
 */
export function sumar(valores: readonly number[]): number {
  return redondearCentavos(valores.reduce((total, v) => total + v, 0));
}

/** Un monto de `moneda` en pesos: en USD lo multiplica por `tipoCambio`; en MXN lo deja como está. Redondea a centavos. */
export function aPesos(monto: number, moneda: Moneda, tipoCambio: number): number {
  return redondearCentavos(moneda === "USD" ? monto * tipoCambio : monto);
}
