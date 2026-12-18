/*
 * API pública de `contabilidad` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  CuentaContable,
  Cumplimiento,
  EstadoPoliza,
  MarcaIndicador,
  MovimientoPoliza,
  Naturaleza,
  Obligacion,
  OrigenPoliza,
  OrigenTipoPoliza,
  Periodicidad,
  Poliza,
  RubroCuenta,
  TipoCuenta,
  TipoPoliza,
} from "./dominio/tipos";

export {
  balanceGeneral,
  estadoDeResultados,
  estadoDeResultadosPorMes,
  saldosParaIndicadores,
  type BalanceGeneral,
  type EstadoDeResultados,
  type SaldosIndicadores,
} from "./dominio/estados";

export {
  indicadoresFinancieros,
  recomendaciones,
  variacion,
  type IndicadoresFinancieros,
  type Recomendacion,
} from "./dominio/indicadores";

export {
  resultadoPorProyecto,
  type DesgloseCategoria,
  type ResultadoProyecto,
} from "./dominio/resultado-por-proyecto";

export { erroresDePoliza } from "./dominio/polizas";

export {
  repoCuentasContables,
  repoCumplimientos,
  repoObligaciones,
  repoPolizas,
} from "./datos/repositorios";

/* Contabilidad automática: de la factura a la póliza (sub-plan 09 del catálogo 88). */

export {
  esSugerida,
  motivoParaNoConfirmar,
  textoDeContabilidadAutomatica,
  type ResultadoContabilidadAutomatica,
} from "./dominio/sugeridas";

export {
  confirmarPolizaSugerida,
  confirmarPolizasSugeridas,
  descartarPolizaSugerida,
  ejecutarContabilidadAutomatica,
  proponerPolizaDeCuenta,
  sugerirPolizasDeCfdi,
  type ResultadoConfirmacion,
} from "./datos/servicios-automaticas";

/* Estatus por operación, para el panel de sincronización de la cobranza de rentas (sub-plan 21e). */

export {
  estatusDeOperaciones,
  resumenDeEstatus,
  type OperacionContable,
} from "./dominio/estatus";
