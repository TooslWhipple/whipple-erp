import { ahora, hoy } from "../fechas";
import type { FechaISO, MomentoISO } from "../tipos";

/** Quién escribe, en qué sucursal y en qué momento: lo que la capa de datos necesita de la sesión. */
export interface ContextoDatos {
  usuarioId: string;
  sucursalActivaId: string | null;
  hoy: FechaISO;
  ahora: MomentoISO;
}

let proveedor: (() => ContextoDatos) | undefined;

/** Conecta la capa de datos con la sesión (lo hace `proveedores.tsx`, o las pruebas). */
export function configurarContextoDatos(nuevo: () => ContextoDatos): void {
  proveedor = nuevo;
}

/** El contexto vigente; sin sesión conectada, un usuario de sistema y "Todas". */
export function contextoDatos(): ContextoDatos {
  if (proveedor) {
    return proveedor();
  }
  return { usuarioId: "sistema", sucursalActivaId: null, hoy: hoy(), ahora: ahora() };
}
