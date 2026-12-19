/*
 * Claves de `localStorage` de la aplicación. Viven en un módulo sin
 * dependencias para que el script en línea del layout (que corre antes de
 * hidratar) y los stores lean de la misma fuente.
 */

/** Configuración de la empresa y preferencias (forma de zustand persist). */
export const CLAVE_CONFIGURACION = "whipple-erp:configuracion";

/** Sesión activa (forma de zustand persist). */
export const CLAVE_SESION = "whipple-erp:sesion";

/**
 * Pasos vistos del Recorrido de demo (forma de zustand persist). Fuera del
 * prefijo de datos: sobrevive al reinicio por huella y a «Restablecer datos demo».
 */
export const CLAVE_RECORRIDO = "whipple-erp:recorrido";

/**
 * Prefijo de las claves de datos. No cambia: para descartar lo guardado
 * cuando cambian las semillas se sube `VERSION_SEMILLAS`.
 */
export const PREFIJO_DATOS = "whipple-erp:v1:";

/** Modo de datos, fuera del prefijo para sobrevivir a `borrarTodo`. */
export const CLAVE_MODO = "whipple-erp:modo";

/**
 * Versión de las semillas: se sube cuando cambia una semilla que ya existía.
 * Entra en la huella de datos, así el navegador descarta los datos viejos.
 */
export const VERSION_SEMILLAS = 18;

/** Huella de los datos guardados, fuera del prefijo para sobrevivir a `borrarTodo`. */
export const CLAVE_HUELLA = "whipple-erp:huella";
