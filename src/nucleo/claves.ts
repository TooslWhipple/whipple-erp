/*
 * Claves de `localStorage` de la aplicación. Viven en un módulo sin
 * dependencias para que el script en línea del layout (que corre antes de
 * hidratar) y los stores lean de la misma fuente.
 */

/** Configuración de la empresa y preferencias (forma de zustand persist). */
export const CLAVE_CONFIGURACION = "whipple-erp:configuracion";

/** Sesión activa (forma de zustand persist). */
export const CLAVE_SESION = "whipple-erp:sesion";

/** Prefijo de las claves de datos; cambiar la versión descarta lo guardado. */
export const PREFIJO_DATOS = "whipple-erp:v1:";

/** Modo de datos, fuera del prefijo para sobrevivir a `borrarTodo`. */
export const CLAVE_MODO = "whipple-erp:modo";
