import { formatMoneda, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import type { CeldaReporte, TipoValor } from "./tipos";

/** Tipo de un valor numérico de reporte (indicador o eje). */
export type TipoNumerico = Exclude<TipoValor, "texto">;

/** Texto de una cifra según su tipo: moneda, porcentaje o número. */
export function textoDeValor(valor: number, tipo: TipoNumerico): string {
  if (tipo === "moneda") return formatMoneda(valor);
  if (tipo === "porcentaje") return formatPorcentaje(valor);
  return formatNumero(valor);
}

/** Texto plano de una celda: «—» sin dato, el texto tal cual o la cifra con su formato. */
export function textoDeCelda(valor: CeldaReporte, tipo: TipoValor): string {
  if (valor === null) return "—";
  if (typeof valor === "string") return valor;
  return textoDeValor(valor, tipo === "texto" ? "numero" : tipo);
}
