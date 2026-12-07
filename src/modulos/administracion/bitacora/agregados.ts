import type { AccionBitacora, EventoBitacora } from "@/nucleo/auditoria/bitacora";
import type { FechaISO } from "@/nucleo/tipos";
import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";
import { MODULOS } from "@/modulos/registro";

/** Valor del filtro de módulo para los eventos del núcleo. */
export const MODULO_SISTEMA = "sistema";

/**
 * El módulo de un evento: el prefijo de su colección, si es un módulo del
 * registro. Las colecciones del núcleo (`nucleo.*`) no tienen módulo (`null`).
 */
export function moduloDeColeccion(
  coleccion: string,
  modulos: readonly ManifiestoModulo[],
): string | null {
  const prefijo = coleccion.split(".")[0];
  return modulos.some((modulo) => modulo.id === prefijo) ? prefijo : null;
}

export interface FiltrosBitacora {
  usuarioId?: string;
  accion?: AccionBitacora;
  /** Id de un módulo, o `MODULO_SISTEMA` para los eventos del núcleo. */
  modulo?: string;
  desde?: FechaISO;
  hasta?: FechaISO;
  /** Con una sucursal activa se conservan sus eventos y los que no tienen sucursal; `null` los conserva todos. */
  sucursalActivaId: string | null;
}

/** Eventos que cumplen los filtros (extremos de fecha incluidos), del más reciente al más antiguo. */
export function filtrarEventos(
  eventos: readonly EventoBitacora[],
  filtros: FiltrosBitacora,
  modulos: readonly ManifiestoModulo[] = MODULOS,
): EventoBitacora[] {
  return eventos
    .filter((evento) => {
      const dia = evento.creadoEn.slice(0, 10);
      if (filtros.usuarioId !== undefined && evento.usuarioId !== filtros.usuarioId) {
        return false;
      }
      if (filtros.accion !== undefined && evento.accion !== filtros.accion) {
        return false;
      }
      if (filtros.modulo !== undefined) {
        const modulo = moduloDeColeccion(evento.coleccion, modulos) ?? MODULO_SISTEMA;
        if (modulo !== filtros.modulo) {
          return false;
        }
      }
      if (filtros.desde !== undefined && dia < filtros.desde) {
        return false;
      }
      if (filtros.hasta !== undefined && dia > filtros.hasta) {
        return false;
      }
      return (
        filtros.sucursalActivaId === null ||
        evento.sucursalId === null ||
        evento.sucursalId === filtros.sucursalActivaId
      );
    })
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn) || b.id.localeCompare(a.id));
}
