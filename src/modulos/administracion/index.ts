/*
 * API pública de `administracion` para otros módulos (sub-plan 21e del
 * catálogo 88): solo lo que usa el panel de sincronización de la cobranza de
 * rentas. No importa `@/modulos/registro` directamente: lo alcanza por
 * `@/nucleo/sesion/semilla`, igual que el índice de Finanzas. No cierra ciclo
 * porque `registro` no llega a este índice ni a sus consumidores.
 */

export type { LoteDeSincronizacion } from "./integraciones/dominio/tipos";

export { repoLotesDeSincronizacion } from "./integraciones/datos/repositorios";

export {
  MOTIVO_SIN_CONTABILIDAD,
  MOTIVO_SIN_SUCURSAL,
  sincronizar,
} from "./integraciones/datos/servicios";
