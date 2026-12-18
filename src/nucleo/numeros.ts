/** Si `valor` es un entero entre `minimo` y `maximo`, ambos incluidos; sin valor, no lo es. */
export function esEnteroEntre(
  valor: number | undefined,
  minimo: number,
  maximo: number,
): boolean {
  return (
    valor !== undefined && Number.isInteger(valor) && valor >= minimo && valor <= maximo
  );
}

/** Promedio aritmético de `valores`; 0 si no hay ninguno. */
export function promedio(valores: readonly number[]): number {
  return valores.length === 0 ? 0 : valores.reduce((s, v) => s + v, 0) / valores.length;
}
