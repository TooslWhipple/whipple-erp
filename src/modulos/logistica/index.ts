/*
 * API pública de `logistica` (Contrato del sub-plan 11). Otros módulos
 * importan solo de aquí; `distanciaKm` vive en `src/nucleo/geo.ts`.
 */

export type {
  EstadoParada,
  EstadoRuta,
  HoraDelDia,
  ParadaDeRuta,
  ParametrosDeTraslado,
  ResultadoDeParada,
  RutaDeReparto,
  TipoDeRuta,
  UnidadDeReparto,
} from "./dominio/tipos";

export {
  ETIQUETA_ESTADO_PARADA,
  ETIQUETA_ESTADO_RUTA,
  ETIQUETA_TIPO_RUTA,
  TONO_ESTADO_PARADA,
  TONO_ESTADO_RUTA,
} from "./dominio/tipos";

export {
  diferenciaEnMinutos,
  esHoraValida,
  horaDe,
  minutosDe,
  sumarMinutos,
} from "./dominio/horario";

export {
  FACTOR_DE_RUTA,
  MINUTOS_POR_PARADA,
  VELOCIDAD_PROMEDIO_KMH,
  avanceDeRuta,
  horariosDeRuta,
  kmDeRuta,
  kmRecorridos,
  minutosDeTraslado,
  ordenarParadas,
  semaforoDeAvance,
  tramosDeRuta,
  type AvanceDeRuta,
  type TramoDeRuta,
} from "./dominio/rutas";

export {
  JORNADA_MINUTOS,
  PARAMETROS_DE_TRASLADO_POR_OMISION,
  costoDeTraslado,
  litrosDeTraslado,
  validarParametros,
} from "./dominio/traslados";

export {
  TOLERANCIA_ETA_MINUTOS,
  desfaseDeRuta,
  estadoDeUnidad,
  etaVigente,
  paradaResuelta,
  rutaEnRiesgo,
  type EstadoDeUnidad,
  type VistaDeUnidad,
} from "./dominio/monitor";

export {
  DIAS_DE_HORIZONTE_DE_REPARTO,
  MAXIMO_DE_VISITAS,
  type CandidatoDeVisita,
} from "./dominio/candidatos";

export {
  OPERADOR_DEMO_ID,
  SALIDA_DE_VISITAS,
  TIPO_AUTORIZACION_GASOLINA,
} from "./datos/demo";

export {
  repoParametrosDeTraslado,
  repoRutas,
  repoUnidadesDeReparto,
} from "./datos/repositorios";

export {
  coordenadasDeCliente,
  kmPlaneadosDe,
  kmRecorridosDe,
  llegadasPlaneadasDe,
  puntosDeRuta,
  ubicacionDeSucursal,
} from "./datos/ubicacion";

export { pedidosPorRepartirAhora, visitasSugeridas } from "./datos/candidatos";

export {
  costoDeRuta,
  costoDeTrasladosPorSucursal,
  cuentaParaCosto,
  gasolinaDelMes,
  guardarParametrosDeTraslado,
  parametrosDeTraslado,
  solicitarGasolinaAdicional,
  ventaDelDiaDeVendedor,
} from "./datos/traslados";

export {
  cancelarRuta,
  cerrarRuta,
  iniciarRuta,
  llegarAParada,
  programarRuta,
  resolverParada,
  type EntradaDeRuta,
} from "./datos/servicios";

/* App de campo (sub-plan 11b): su API y los indicadores de reparto que lee el 17. */

export * from "./campo";
