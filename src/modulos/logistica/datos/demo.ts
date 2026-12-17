import type { HoraDelDia } from "../dominio/tipos";

/*
 * Datos planos de la demostración de logística. El manifiesto importa este
 * archivo, así que no importa semillas, repositorios ni servicios.
 */

/** Sucursal de la demostración (Matriz Monterrey). */
export const SUCURSAL_DEMO = "suc-001";

/** Salida de «Armar mi ruta de hoy». */
export const SALIDA_DE_VISITAS: HoraDelDia = "09:00";

/** Las seis unidades sembradas: cuatro en la Matriz y dos en Guadalajara. */
export const IDS_UNIDADES_DEMO: readonly string[] = [
  "uni-0001",
  "uni-0002",
  "uni-0003",
  "uni-0004",
  "uni-0005",
  "uni-0006",
];

/** La unidad U-03, la que la semilla deja en riesgo. */
export const UNIDAD_EN_RIESGO_ID = "uni-0001";

/** Operador de reparto de la unidad U-03 (el usuario lo crea el 11b). */
export const OPERADOR_DEMO_ID = "usr-017";

/** Tipo de autorización de la gasolina adicional de un vendedor. */
export const TIPO_AUTORIZACION_GASOLINA = "logistica.gasolina-adicional";
