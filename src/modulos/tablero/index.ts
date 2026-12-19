/*
 * API pública de `tablero`. Los parámetros del tablero (cualquier módulo puede
 * leer la venta mínima funcional sin cerrar un ciclo) y la matriz de eficiencia
 * que consume el copiloto de operación (sub-plan 18). Sin pantallas.
 * También las tareas del tablero operativo, para los focos rojos de ese copiloto.
 * Advertencia: este índice carga `@/modulos/proyectos` (y por él
 * `@/modulos/catalogos`), así que `proyectos` y `catalogos` no deben importarlo.
 */

export {
  VENTA_MINIMA_POR_OMISION,
  guardarParametrosDeTablero,
  parametrosDeTablero,
  repoParametrosDeTablero,
  type ParametrosDeTablero,
} from "./datos/parametros";

export {
  CLAVE_FILA_GENERAL,
  META_GENERAL,
  matrizDeEficiencia,
  type FilaDeEficiencia,
  type PestanaDeEficiencia,
} from "./eficiencia/dominio/eficiencia";

export {
  resumenDeTareas,
  tareasDelTablero,
  type GrupoDeTareas,
  type TareaDelTablero,
} from "./operativo/agregados";

export {
  diaDeLaSemana,
  etiquetaDeFrecuencia,
  type ReporteProgramado,
} from "./programados/dominio";

/* Los reportes programados de plazas, para el copiloto de plazas (sub-plan 21d). */
export { repoReportesProgramados } from "./programados/datos/repositorio";
