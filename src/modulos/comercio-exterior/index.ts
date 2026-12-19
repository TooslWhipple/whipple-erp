/*
 * API pública de `comercio-exterior` (Contrato del sub-plan 17c del catálogo
 * 88). La usa el copiloto de abasto (sub-plan 18) para leer los embarques, su
 * alerta de ETA vencida y los indicadores, sin importar rutas internas. No
 * exporta pantallas, el manifiesto ni las alertas del módulo.
 */

export type { Embarque, EstadoDeEmbarque } from "./dominio/tipos";

export type { AlertaDeEmbarque, IndicadoresDeEmbarques } from "./dominio/embarques";
export {
  REGLA_ETA_VENCIDA,
  alertaDeEmbarque,
  indicadoresDeEmbarques,
} from "./dominio/embarques";

export { ETIQUETA_ESTADO_EMBARQUE, esActivo } from "./dominio/estados";

export { repoEmbarques } from "./datos/repositorios";
