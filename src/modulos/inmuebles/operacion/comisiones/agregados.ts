import { totalesDeComisiones } from "../dominio/comisiones";
import type { Comision } from "../dominio/tipos";

/*
 * Lo que muestra la pantalla de comisiones (paso 14 del sub-plan 12): el
 * estado de cuenta por usuario y el detalle por contrato y concepto.
 */

export interface EstadoDeCuentaDeComisiones {
  usuarioId: string;
  generado: number;
  pagado: number;
  pendiente: number;
  comisiones: number;
}

/** Generado, pagado y pendiente por usuario; primero quien más tiene pendiente. */
export function estadoDeCuentaPorUsuario(
  comisiones: readonly Comision[],
): EstadoDeCuentaDeComisiones[] {
  const porUsuario = new Map<string, Comision[]>();
  for (const comision of comisiones) {
    porUsuario.set(comision.usuarioId, [
      ...(porUsuario.get(comision.usuarioId) ?? []),
      comision,
    ]);
  }
  return [...porUsuario.entries()]
    .map(([usuarioId, propias]) => ({
      usuarioId,
      ...totalesDeComisiones(propias),
      comisiones: propias.length,
    }))
    .sort((a, b) => b.pendiente - a.pendiente || a.usuarioId.localeCompare(b.usuarioId));
}

/** El detalle, de la más reciente a la más antigua; las pendientes antes que las pagadas el mismo día. */
export function detalleDeComisiones(comisiones: readonly Comision[]): Comision[] {
  return comisiones.toSorted(
    (a, b) =>
      b.generadaEl.localeCompare(a.generadaEl) ||
      Number(a.pagadaEl !== undefined) - Number(b.pagadaEl !== undefined) ||
      a.contratoId.localeCompare(b.contratoId) ||
      a.concepto.localeCompare(b.concepto),
  );
}
