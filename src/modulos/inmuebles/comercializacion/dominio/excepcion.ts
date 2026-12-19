/*
 * Constantes de la excepción de precio en el motor de autorizaciones. Viven en
 * el dominio, sin importar nada, para que el aporte, los datos y las pantallas
 * las tomen de aquí y no al revés (dominio ← datos).
 */

/** Tipo de autorización de una excepción de precio en el motor de autorizaciones. */
export const TIPO_EXCEPCION = "inmuebles.excepcion-de-precio";

/** Ventas la solicita, Dirección la autoriza y quien cuida los precios la aplica (decisión 8). */
export const PASOS_EXCEPCION: readonly { permiso: string; etiqueta: string }[] = [
  { permiso: "inmuebles.excepciones.autorizar", etiqueta: "Dirección" },
  { permiso: "inmuebles.excepciones.aplicar", etiqueta: "Aplicación" },
];
