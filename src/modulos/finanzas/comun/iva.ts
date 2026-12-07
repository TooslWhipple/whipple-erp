import { TASAS_IVA } from "@/modulos/catalogos";
import { formatPorcentaje } from "@/nucleo/formato";

import { calcularIva } from "../dominio/cuentas";

/** Modo de captura del IVA en el formulario: una tasa (la fracción como texto) o monto fijo. */
export const MODO_MONTO_FIJO = "MONTO";

/** Tasas de mayor a menor, como las ofrece el formulario: 16%, 8% y 0%. */
const TASAS = [...TASAS_IVA].sort((a, b) => b - a);

export const OPCIONES_IVA: readonly { valor: string; etiqueta: string }[] = [
  ...TASAS.map((tasa) => ({ valor: String(tasa), etiqueta: formatPorcentaje(tasa, 0) })),
  { valor: MODO_MONTO_FIJO, etiqueta: "Monto fijo" },
];

export const ETIQUETA_MODO_IVA: Record<string, string> = Object.fromEntries(
  OPCIONES_IVA.map((opcion) => [opcion.valor, opcion.etiqueta]),
);

/** IVA según el modo elegido: la tasa sobre el subtotal o el monto capturado. */
export function ivaSegunModo(subtotal: number, modo: string, montoFijo: number): number {
  return modo === MODO_MONTO_FIJO
    ? calcularIva(subtotal, "MONTO", montoFijo)
    : calcularIva(subtotal, "PORCENTAJE", Number(modo));
}

/** Al editar: la tasa cuyo IVA coincide al centavo con el guardado o, si ninguna, monto fijo. */
export function modoIvaDeCuenta(subtotal: number, iva: number): string {
  const tasa = TASAS.find((t) => calcularIva(subtotal, "PORCENTAJE", t) === iva);
  return tasa === undefined ? MODO_MONTO_FIJO : String(tasa);
}
