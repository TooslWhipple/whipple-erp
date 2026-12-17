/*
 * API pública de `tablero` (Contrato del sub-plan 17 del catálogo 88). Solo
 * los parámetros del tablero, sin pantallas: cualquier módulo puede leer la
 * venta mínima funcional sin cerrar un ciclo con lo que el tablero importa.
 */

export {
  VENTA_MINIMA_POR_OMISION,
  guardarParametrosDeTablero,
  parametrosDeTablero,
  repoParametrosDeTablero,
  type ParametrosDeTablero,
} from "./datos/parametros";
