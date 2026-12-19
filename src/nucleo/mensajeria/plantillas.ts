const VARIABLE = /\{\{\s*([\p{L}\p{N}_.-]+)\s*\}\}/gu;

/**
 * Reemplaza las variables `{{nombre}}` del cuerpo con sus valores. Las que no
 * traen valor se dejan tal cual en el texto y se listan (una vez cada una) en `faltantes`.
 */
export function renderPlantilla(
  cuerpo: string,
  valores: Record<string, string>,
): { texto: string; faltantes: string[] } {
  const faltantes: string[] = [];
  const texto = cuerpo.replace(VARIABLE, (completa, nombre: string) => {
    const valor = Object.hasOwn(valores, nombre) ? valores[nombre] : undefined;
    if (valor === undefined) {
      if (!faltantes.includes(nombre)) {
        faltantes.push(nombre);
      }
      return completa;
    }
    return valor;
  });
  return { texto, faltantes };
}

/** Nombres de las variables `{{...}}` que quedan sin reemplazar en un texto. */
export function variablesSinReemplazar(texto: string): string[] {
  const nombres = new Set<string>();
  for (const coincidencia of texto.matchAll(VARIABLE)) {
    nombres.add(coincidencia[1]);
  }
  return [...nombres];
}
