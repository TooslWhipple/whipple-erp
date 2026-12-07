/*
 * API pública de `inventario` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  Almacen,
  ClaseMovimiento,
  Existencia,
  MovimientoInventario,
  OrigenMovimiento,
  RenglonKardex,
  SentidoAjuste,
  TipoMovimiento,
} from "./dominio/tipos";

export {
  CLASES_MOVIMIENTO,
  ETIQUETA_CLASE_MOVIMIENTO,
  TONO_CLASE_MOVIMIENTO,
  claseDeMovimiento,
  etiquetaDeMovimiento,
  existenciaDe,
  existencias,
  kardex,
  ordenarMovimientos,
  redondearCantidad,
  validarSalida,
  valorDeInventario,
} from "./dominio/existencias";

export { repoAlmacenes, repoMovimientosInventario } from "./datos/repositorios";

export {
  desactivarAlmacen,
  guardarAlmacen,
  reactivarAlmacen,
  registrarAjuste,
  registrarEntrada,
  registrarSalida,
  traspasar,
  type AjusteInventario,
  type DatosAlmacen,
  type EntradaInventario,
  type SalidaInventario,
  type TraspasoInventario,
} from "./datos/servicios";

export {
  IDS_ORDENES_PARCIALES_SEMBRADAS,
  PREFIJO_FOLIO_ORDEN,
  semillaAlmacenes,
  semillaMovimientos,
} from "./datos/semillas";
