/*
 * API pública de `mantenimiento`. Otros módulos importan solo de aquí.
 */

export type {
  Activo,
  AvisoRecall,
  CategoriaMantenimiento,
  CentroDeMantenimiento,
  ComponenteDeTipo,
  EstadoVisibleOrden,
  EstatusActivo,
  EstatusOrden,
  FamiliaEquipo,
  IngresoATaller,
  MovimientoActivo,
  OrdenDeMantenimiento,
  PlanPreventivo,
  PresupuestoDeMantenimiento,
  Recall,
  Sede,
  TipoCentro,
  TipoDeEquipo,
  TipoOrden,
  TipoSede,
  TipoUbicacion,
  UbicacionActivo,
} from "./dominio/tipos";

export {
  repoActivos,
  repoCentros,
  repoIngresos,
  repoOrdenes,
  repoPlanes,
  repoPresupuestos,
  repoRecalls,
  repoSedes,
  repoTiposDeEquipo,
} from "./datos/repositorios";

export {
  agregarEvidencia,
  cancelarOrden,
  crearOrden,
  desligarFactura,
  editarOrden,
  fijarPresupuesto,
  finalizarOrden,
  generarPreventivos,
  guardarPlan,
  iniciarOrden,
  ligarFactura,
  quitarEvidencia,
  solicitarSobregiroDeNuevo,
  type EntradaOrden,
  type EntradaPlan,
  type MomentoEvidencia,
} from "./datos/servicios";

export {
  abrirOrdenDeTaller,
  crearActivo,
  crearRecall,
  darSalidaDeTaller,
  diagnosticar,
  editarActivo,
  ingresarATaller,
  registrarHoras,
  type EntradaActivo,
} from "./datos/servicios-activos";

export {
  ETIQUETA_ESTADO_ORDEN,
  TONO_ESTADO_ORDEN,
  estadoVisible,
} from "./dominio/ordenes";
export {
  consumoDelCentro,
  montoDeOrden,
  nivelPresupuesto,
  rutaDeOrden,
  TIPO_AUTORIZACION_SOBREGIRO,
  type NivelPresupuesto,
} from "./dominio/presupuesto";
export {
  ESTATUS_EN_TALLER,
  ETIQUETA_ESTATUS_ACTIVO,
  TONO_ESTATUS_ACTIVO,
  esComponente,
  estaEnTaller,
  etiquetaDeActivo,
  tipoDe,
  type EstatusEnTaller,
} from "./dominio/activos";
export {
  filasDeTaller,
  resumenDeTaller,
  tarifaDeActivo,
  type FilaTaller,
} from "./dominio/talleres";
