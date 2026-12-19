/*
 * API pública de `espacios` (Contrato del sub-plan 12b). Otros módulos, como
 * el portal del cliente, importan solo de aquí.
 */

export type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  EstadoDeOficina,
  EstadoDePublicacion,
  EstadoDeReserva,
  LugarDeSede,
  OcupacionDeSala,
  PisoDeSede,
  Publicacion,
  ReservaDeSala,
  SedeDeEspacios,
  TarifaDeEspacio,
  TipoDeEspacio,
  VisitaDeRecepcion,
} from "./dominio/tipos";

export {
  ETIQUETA_ESTADO_DE_OFICINA,
  ETIQUETA_TIPO_DE_ESPACIO,
  comoFacturable,
  contratosVigentesDeOficina,
  estadoDeOficina,
  esSala,
} from "./dominio/oficinas";

export {
  ETIQUETA_ESTADO_DE_RESERVA,
  HORA_DE_APERTURA,
  HORA_DE_CIERRE,
  HORAS_DE_FIN,
  HORAS_DE_INICIO,
  HORAS_MAXIMAS_POR_RESERVA,
  TONO_ESTADO_DE_RESERVA,
  diasParaReservar,
  franjasLibres,
  momentoLocal,
  puedeReservar,
  reservaEmpezo,
  textoDeFranjas,
  textoDeHora,
  type FranjaLibre,
} from "./dominio/salas";

export { MINUTOS_DE_TOLERANCIA } from "./dominio/recepcion";

export {
  repoApartados,
  repoContratosDeOficina,
  repoEspacios,
  repoReservasDeSala,
  repoSedesDeEspacios,
  repoTarifas,
  repoVisitas,
} from "./datos/repositorios";

export { semillaContratosDeOficina, semillaEspacios } from "./datos/semillas";

export { cancelarReservaDeSala, reservarSala } from "./datos/servicios-reservas";
