/*
 * API pública de `inventario` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  Almacen,
  ClaseMovimiento,
  DanoDeMercancia,
  DisposicionDano,
  EstadoCargo,
  EstadoReposicion,
  EstatusDano,
  Existencia,
  MovimientoInventario,
  OrigenMovimiento,
  PartidaDeReposicion,
  RenglonKardex,
  SentidoAjuste,
  SolicitudDeReposicion,
  TipoDano,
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

export {
  repoAlmacenes,
  repoDanos,
  repoMovimientosInventario,
  repoReposiciones,
} from "./datos/repositorios";

export {
  desactivarAlmacen,
  guardarAlmacen,
  reactivarAlmacen,
  registrarAjuste,
  registrarEntrada,
  registrarEnvioEntreSucursales,
  registrarRecepcionEntreSucursales,
  registrarSalida,
  registrarSalidaDeVenta,
  traspasar,
  type AjusteInventario,
  type DatosAlmacen,
  type EntradaInventario,
  type EnvioEntreSucursales,
  type RecepcionEntreSucursales,
  type SalidaDeVenta,
  type SalidaInventario,
  type TraspasoInventario,
} from "./datos/servicios";

export {
  IDS_ORDENES_PARCIALES_SEMBRADAS,
  PREFIJO_FOLIO_ORDEN,
  semillaAlmacenes,
  semillaMovimientos,
} from "./datos/semillas";

/*
 * Abasto en inventario (sub-plan 10 del catálogo 88): lo que consumen la
 * Planeación MRP y el Scorecard de compras (10b) y el portal de proveedores
 * (10c). Los servicios de escritura de daños y de cascos no salen de aquí.
 */

export {
  DISPOSICIONES_DANO,
  ESTATUS_DANO,
  ETIQUETA_DISPOSICION_DANO,
  ETIQUETA_ESTADO_CARGO,
  ETIQUETA_ESTATUS_DANO,
  ETIQUETA_PESTANA_DANO,
  ETIQUETA_TIPO_DANO,
  PESTANAS_DANO,
  TIPOS_DANO,
  TONO_ESTADO_CARGO,
  TONO_ESTATUS_DANO,
  cargoAProveedor,
  cargosDeProveedor,
  danosDeProveedor,
  danosDelPeriodo,
  estadoDeCargo,
  filtrarDanos,
  indiceDeDanos,
  type CargosDeProveedor,
  type IndiceDeDanos,
  type PestanaDano,
} from "./dominio/danos";

export {
  OBJETIVO_COBERTURA_DIAS,
  TONO_NIVEL_COBERTURA,
  VENTANA_CONSUMO_DIAS,
  cantidadSugerida,
  claveDeTransito,
  coberturaEnDias,
  coberturaPorSucursal,
  combinarCobertura,
  consumoDiario,
  nivelDeCobertura,
  type CoberturaCombinada,
  type CoberturaDeProducto,
  type NivelCobertura,
} from "./dominio/cobertura";

export { FAMILIAS, FAMILIA_SIN_CLASIFICAR, familiaDeProducto } from "./dominio/familias";

export { TIPO_AUTORIZACION_REPOSICION, estadoDeReposicion } from "./dominio/reposicion";

export { solicitarReposicion } from "./datos/servicios-abasto";

export { semillaDanos } from "./datos/semillas-danos";
