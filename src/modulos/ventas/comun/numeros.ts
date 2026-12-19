import { z } from "zod";

/**
 * Un número capturado en un formulario: vacío llega como `NaN` y lo juzga la
 * regla del dominio, que da el mensaje de su campo.
 */
export const esquemaNumeroCapturado = z.union([z.number(), z.nan()]);

/** Número capturado en un formulario: vacío o inválido cuenta como cero en los importes en vivo. */
export function numeroCapturado(valor: number): number {
  return Number.isFinite(valor) ? valor : 0;
}
