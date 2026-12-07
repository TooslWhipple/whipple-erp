/** Valor del filtro de vendedor que no filtra. */
export const CUALQUIER_VENDEDOR = "todos";

/**
 * Decisión 7: un vendedor ve lo suyo; quien tiene `ventas.vendedores.ver-equipo`
 * ve todo. Sin usuario no se ve nada.
 */
export function visiblesPara<T extends { vendedorId: string }>(
  filas: readonly T[],
  usuarioId: string | undefined,
  verEquipo: boolean,
): T[] {
  if (verEquipo) {
    return [...filas];
  }
  return usuarioId === undefined
    ? []
    : filas.filter((fila) => fila.vendedorId === usuarioId);
}

/** Filtro de vendedor de las listas: `CUALQUIER_VENDEDOR` no filtra. */
export function deVendedor<T extends { vendedorId: string }>(
  filas: readonly T[],
  vendedorId: string,
): T[] {
  return vendedorId === CUALQUIER_VENDEDOR
    ? [...filas]
    : filas.filter((fila) => fila.vendedorId === vendedorId);
}

/**
 * Vendedor de un documento nuevo: el propio usuario si vende; si no (un
 * director, por ejemplo), el primer vendedor activo.
 */
export function vendedorPorOmision(
  vendedores: readonly { id: string; activo: boolean }[],
  usuarioId: string | undefined,
): string | undefined {
  if (vendedores.some((v) => v.id === usuarioId)) {
    return usuarioId;
  }
  return vendedores.find((v) => v.activo)?.id ?? usuarioId;
}
