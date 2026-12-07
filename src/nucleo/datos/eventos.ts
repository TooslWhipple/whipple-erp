import type { Entidad } from "../tipos";
import { almacenActivo } from "./almacen";
import { contextoDatos } from "./contexto";

/*
 * Escritura de bajo nivel de la bitácora. Vive aparte de `repositorio.ts` y no
 * lo importa: así el repositorio registra sus eventos sin ciclo de módulos ni
 * recursión.
 */

export type AccionBitacora =
  "CREAR" | "EDITAR" | "ELIMINAR" | "PAGO" | "ESTADO" | "CONFIGURACION";

export interface EventoBitacora extends Entidad {
  sucursalId: string | null;
  usuarioId: string;
  accion: AccionBitacora;
  coleccion: string;
  etiqueta: string;
  entidadId?: string;
  descripcion: string;
}

export type NuevoEvento = Pick<
  EventoBitacora,
  "accion" | "coleccion" | "etiqueta" | "descripcion"
> & { entidadId?: string };

export const COLECCION_BITACORA = "nucleo.bitacora";
export const PREFIJO_BITACORA = "bit";

/** Eventos que se conservan: los más recientes, para no llenar el almacenamiento. */
const MAXIMO_EVENTOS = 1000;

/** Siguiente id de la colección: el prefijo más uno sobre el mayor consecutivo existente. */
export function siguienteId(prefijo: string, filas: readonly Entidad[]): string {
  const patron = new RegExp(`^${prefijo}-(\\d+)$`);
  const mayor = filas.reduce((max, fila) => {
    const coincidencia = patron.exec(fila.id);
    return coincidencia ? Math.max(max, Number(coincidencia[1])) : max;
  }, 0);
  return `${prefijo}-${String(mayor + 1).padStart(4, "0")}`;
}

/** Escribe un evento con el usuario, la sucursal y el momento del contexto. */
export function escribirEvento(evento: NuevoEvento): EventoBitacora {
  const almacen = almacenActivo();
  const contexto = contextoDatos();
  const actuales = almacen.leer<EventoBitacora>(COLECCION_BITACORA) ?? [];
  const fila: EventoBitacora = {
    id: siguienteId(PREFIJO_BITACORA, actuales),
    creadoEn: contexto.ahora,
    actualizadoEn: contexto.ahora,
    sucursalId: contexto.sucursalActivaId,
    usuarioId: contexto.usuarioId,
    accion: evento.accion,
    coleccion: evento.coleccion,
    etiqueta: evento.etiqueta,
    descripcion: evento.descripcion,
    ...(evento.entidadId === undefined ? {} : { entidadId: evento.entidadId }),
  };
  almacen.escribir(COLECCION_BITACORA, [...actuales, fila].slice(-MAXIMO_EVENTOS));
  return fila;
}
