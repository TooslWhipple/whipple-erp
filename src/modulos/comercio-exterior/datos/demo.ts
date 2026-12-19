/*
 * Ids de los embarques de demostración (decisión 16 del sub-plan 15): la
 * semilla los crea primero, en la Matriz Monterrey, y el recorrido los nombra
 * por su id porque el folio cambia con la fecha de siembra.
 */

/** Sucursal de los cuatro embarques de demostración: la de Compras y Finanzas del recorrido. */
export const SUCURSAL_DEMO = "suc-001";

/** En tránsito, ligado a una orden abierta con seguimiento antes de aduana: listo para avisar al pedido. */
export const EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID = "emb-0001";
/** En aduana desde hace seis días, con el expediente incompleto y ligado a otra orden abierta. */
export const EMBARQUE_EN_ADUANA_DEMO_ID = "emb-0002";
/** En tránsito con la ETA vencida. */
export const EMBARQUE_ETA_VENCIDA_DEMO_ID = "emb-0003";
/** Cerrado, con costos reales en dólares por encima del presupuesto. */
export const EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID = "emb-0004";
