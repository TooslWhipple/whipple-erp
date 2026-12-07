/*
 * API pública de `obra` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  ActividadCronograma,
  ConceptoObra,
  ContratoObra,
  CorteSemanal,
  EstadoCorte,
  EstadoEstimacion,
  EstadoLicitacion,
  EstimacionObra,
  EstimacionObra as Estimacion,
  FaseCronograma,
  Licitacion,
  Semaforo,
} from "./dominio/tipos";

export {
  ETIQUETA_FASE,
  alertasObra,
  avancePlaneadoProyecto,
  indicadoresContrato,
  indicadoresObra,
  montoContrato,
  presupuestoProyecto,
  semaforoDeIndice,
  semaforoDeObra,
  type AlertaObra,
  type IndicadoresContrato,
  type IndicadoresObra,
} from "./dominio/obra";

export {
  resumenFinanciero,
  type RenglonFinanciero,
  type ResumenFinanciero,
} from "./dominio/financiero";

export {
  repoContratosObra,
  repoCortes,
  repoCronograma,
  repoEstimaciones,
  repoLicitaciones,
} from "./datos/repositorios";

export { autorizarEstimacion, cancelarAutorizacion } from "./datos/servicios";
