/** Número capturado en un formulario: vacío o inválido cuenta como cero en los importes en vivo. */
export function numeroCapturado(valor: number): number {
  return Number.isFinite(valor) ? valor : 0;
}
