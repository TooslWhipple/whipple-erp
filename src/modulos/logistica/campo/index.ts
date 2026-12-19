/*
 * API de la app de campo (sub-plan 11b del catálogo 88). La reexporta el
 * índice de `logistica`; dentro del módulo, `campo/` importa lo del 11 por sus
 * rutas internas para no cerrar un ciclo con ese índice.
 */

export { type MomentoDeAviso } from "./dominio/avisos";

export {
  type EncuestaDeEntrega,
  type EntregaDeParada,
  type FirmaDeEntrega,
} from "./dominio/entrega";

export { type AccionDeCampo, type AccionEnCola } from "./dominio/asesores";

export { repoColaDeCampo, repoEntregas } from "./datos/repositorios";

export { avisarAlCliente, avisarRuta } from "./datos/servicios-avisos";

export {
  marcarEntregada,
  marcarNoEntregada,
  salirARuta,
} from "./datos/servicios-entrega";

export { sincronizarCola } from "./datos/servicios-asesores";

export { indicadoresDeReparto } from "./datos/indicadores";
