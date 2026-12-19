import { ahora, hoy } from "../fechas";
import type { FechaISO, MomentoISO } from "../tipos";

/** Quién escribe, en qué sucursal y en qué momento: lo que la capa de datos necesita de la sesión. */
export interface ContextoDatos {
  usuarioId: string;
  sucursalActivaId: string | null;
  hoy: FechaISO;
  ahora: MomentoISO;
}

/** Quien escribe cuando no hay una persona detrás: tareas programadas y cambios automáticos. */
export const USUARIO_SISTEMA = "sistema";

let proveedor: (() => ContextoDatos) | undefined;

/** Conecta la capa de datos con la sesión (lo hace `proveedores.tsx`, o las pruebas). */
export function configurarContextoDatos(nuevo: () => ContextoDatos): void {
  proveedor = nuevo;
}

/** Capas de sustitución parcial que `conContextoDatos` pone sobre el proveedor vigente. */
const capas: Partial<ContextoDatos>[] = [];

/** El contexto vigente; sin sesión conectada, un usuario de sistema y "Todas". */
export function contextoDatos(): ContextoDatos {
  const base: ContextoDatos = proveedor
    ? proveedor()
    : { usuarioId: USUARIO_SISTEMA, sucursalActivaId: null, hoy: hoy(), ahora: ahora() };
  return capas.reduce<ContextoDatos>((actual, capa) => ({ ...actual, ...capa }), base);
}

/**
 * Corre `fn` con una capa parcial de contexto (p. ej. otra sucursal u otro usuario)
 * mezclada sobre el proveedor vigente. Al terminar, también si `fn` lanza, retira solo
 * su capa: un `configurarContextoDatos` hecho mientras `fn` corre sobrevive, y lo que
 * la capa no fija (como `ahora`) sigue corriendo.
 */
export async function conContextoDatos<T>(
  parcial: Partial<ContextoDatos>,
  fn: () => Promise<T>,
): Promise<T> {
  const capa = { ...parcial };
  capas.push(capa);
  try {
    return await fn();
  } finally {
    capas.splice(capas.indexOf(capa), 1);
  }
}
