import {
  activosDelRecall,
  buscarPorSerie,
  repartirRecall,
  tipoDe,
  type FiltroRecall,
  type RepartoRecall,
} from "../dominio/activos";
import type { Activo, Sede, TipoDeEquipo } from "../dominio/tipos";

/** Un resultado de la búsqueda, con su tipo de equipo. */
export interface FilaActivo {
  activo: Activo;
  tipo: TipoDeEquipo;
}

/** Resultados por serie con su tipo; `null` mientras el texto tenga menos de tres caracteres. */
export function resultadosDeBusqueda(
  activos: readonly Activo[],
  tipos: readonly TipoDeEquipo[],
  texto: string,
): FilaActivo[] | null {
  const encontrados = buscarPorSerie(activos, texto);
  return encontrados
    ? encontrados.map((activo) => ({ activo, tipo: tipoDe(tipos, activo.tipoClave) }))
    : null;
}

/** Cuántos activos enseña la pantalla mientras no hay búsqueda. */
export const TOPE_RECIENTES = 10;

/**
 * Los activos más recientes por `fechaCompra` (del más nuevo al más viejo; si
 * empatan, el de `creadoEn` más nuevo), con su tipo y a lo más `TOPE_RECIENTES`.
 */
export function activosRecientes(
  activos: readonly Activo[],
  tipos: readonly TipoDeEquipo[],
): FilaActivo[] {
  return [...activos]
    .sort(
      (a, b) =>
        b.fechaCompra.localeCompare(a.fechaCompra) ||
        b.creadoEn.localeCompare(a.creadoEn),
    )
    .slice(0, TOPE_RECIENTES)
    .map((activo) => ({ activo, tipo: tipoDe(tipos, activo.tipoClave) }));
}

/** Afectados de un recall y su reparto: a quién se avisa y quién va sin aviso. */
export function previoDelRecall(
  activos: readonly Activo[],
  sedes: readonly Sede[],
  filtro: FiltroRecall,
): { afectados: Activo[]; reparto: RepartoRecall } {
  const afectados = activosDelRecall(activos, filtro);
  return { afectados, reparto: repartirRecall(afectados, sedes) };
}
