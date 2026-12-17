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
