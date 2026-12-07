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
  totalesDeOrden,
  transicionRequisicion,
  validarRecepcion,
} from "./dominio/compras";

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
