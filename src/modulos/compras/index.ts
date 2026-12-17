/*
 * API pública de `compras` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  AccionRequisicion,
  EstadoOrden,
  EstadoRequisicion,
  LineaRecepcion,
  OrdenCompra,
  PartidaOrden,
  PartidaRequisicion,
  PendientePartida,
  Recepcion,
  Requisicion,
  TotalesOrden,
  TransicionRequisicion,
} from "./dominio/tipos";

export {
  ESTADOS_ORDEN,
  ESTADOS_REQUISICION,
  ETIQUETA_ESTADO_ORDEN,
  ETIQUETA_ESTADO_REQUISICION,
  TONO_ESTADO_ORDEN,
  TONO_ESTADO_REQUISICION,
  avanceDeRecepcion,
  comprasPorProveedor,
  estadoDeOrden,
  importePorRecibir,
  ivaDeSubtotal,
  pendientePorRecibir,
  totalRecibidoDeOrden,
  totalesDeOrden,
  transicionRequisicion,
  validarRecepcion,
} from "./dominio/compras";

export { enTransitoPorProducto } from "./dominio/transito";

export {
  repoOrdenesCompra,
  repoRecepciones,
  repoRequisiciones,
} from "./datos/repositorios";

export {
  anularFacturaDeOrden,
  aprobarRequisicion,
  cancelarOrden,
  crearOrden,
  crearRequisicion,
  editarRequisicion,
  generarOrden,
  rechazarRequisicion,
  recibirOrden,
  registrarFacturaDeOrden,
  solicitarRequisicion,
  type DatosGenerarOrden,
  type DatosOrden,
  type DatosRequisicion,
  type EntradaRecepcion,
  type FacturaProveedor,
  type PartidaNuevaOrden,
} from "./datos/servicios";

export {
  semillaOrdenesCompra,
  semillaRecepciones,
  semillaRequisiciones,
} from "./datos/semillas";

/*
 * Abasto en compras (sub-plan 10b del catálogo 88): lo que consumen el portal
 * de proveedores (10c) y el recorrido de demo (10d). Las pantallas y los
 * servicios de costeo, etiquetas, llegadas y planeación no salen de aquí.
 */

export {
  ETAPAS_DE_PEDIDO,
  ETIQUETA_ETAPA_PEDIDO,
  TONO_ETAPA_PEDIDO,
  etapaEfectiva,
  etiquetaDeEtapa,
  pedidoAbierto,
  piezasEnBackorder,
  retrasoEnDias,
  seguimientoDe,
  type AvisoDePedido,
  type BackorderDePedidos,
  type DatosDeSeguimiento,
  type EtapaDePedido,
  type EventoDePedido,
  type FuenteDeAviso,
  type SeguimientoDePedido,
} from "./dominio/pedidos";

export {
  TOLERANCIA_DE_MERMA,
  TONO_NIVEL_SCORE,
  nivelDeScore,
  type ClaseDeProveedor,
  type NivelDeScore,
  type ScorecardDeProveedor,
} from "./dominio/scorecard";

export { repoSeguimientosDePedido } from "./datos/repositorios-abasto";

/** Para semillas de otros módulos que ligan órdenes por su etapa (sub-plan 15). */
export { semillaSeguimientos } from "./datos/semillas-pedidos";

export { registrarAvisoDePedido } from "./datos/servicios-pedidos";

export { scorecardsDeProveedores } from "./datos/scorecard-datos";
