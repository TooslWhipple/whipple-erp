function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Siguiente folio de la serie `<prefijo>-<año>-NNNN`, uno más que el mayor de
 * los existentes de ese mismo prefijo y año: "COT-2026-0007".
 */
export function siguienteFolio(
  prefijo: string,
  existentes: readonly string[],
  anio: number,
): string {
  const patron = new RegExp(`^${escaparRegex(prefijo)}-${anio}-(\\d+)$`);
  const mayor = existentes.reduce((max, folio) => {
    const coincidencia = patron.exec(folio);
    return coincidencia ? Math.max(max, Number(coincidencia[1])) : max;
  }, 0);
  return `${prefijo}-${anio}-${String(mayor + 1).padStart(4, "0")}`;
}
