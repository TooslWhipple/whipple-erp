/*
 * API pública de `finanzas` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  CuentaBancaria,
  CuentaBase,
  CuentaPorCobrar,
  CuentaPorPagar,
  EntradaCuenta,
  EstadoCuenta,
  EstadoFacturaSat,
  FacturaSat,
  MetodoPago,
  MovimientoBancario,
  OrigenCuenta,
  Pago,
  RangoAntiguedad,
  ResultadoSeguimiento,
  Seguimiento,
  TipoFacturaSat,
  TipoMovimiento,
  TipoSeguimiento,
} from "./dominio/tipos";

export {
  ESTADOS_CUENTA,
  ETIQUETA_ESTADO_CUENTA,
  ETIQUETA_METODO_PAGO,
  ETIQUETA_ORIGEN_CUENTA,
  METODOS_PAGO,
  TONO_ESTADO_CUENTA,
  calcularIva,
  estadoDeCuenta,
  folioDisponible,
  vencimientoSugerido,
} from "./dominio/cuentas";

export {
  ETIQUETA_RANGO_ANTIGUEDAD,
  RANGOS_ANTIGUEDAD,
  antiguedadSaldos,
  deudores,
  kpisCartera,
  terceroDeCuenta,
  type KpisCartera,
} from "./dominio/cartera";

export { saldoAlDia, saldoDeCuenta, saldosDiarios } from "./dominio/bancos";

export {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoFacturasSat,
  repoMovimientosBancarios,
  repoPagos,
  repoSeguimientos,
} from "./datos/repositorios";

export {
  anularPago,
  cancelarCuenta,
  crearCuentaPorCobrar,
  crearCuentaPorPagar,
  editarCuentaPorCobrar,
  editarCuentaPorPagar,
  registrarPago,
  registrarSeguimiento,
  type CambiosCuentaPorCobrar,
  type CambiosCuentaPorPagar,
  type EntradaPago,
  type EntradaSeguimiento,
} from "./datos/servicios";

export {
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  semillaFacturasSat,
  semillaMovimientosBancarios,
  semillaPagos,
  semillaSeguimientos,
} from "./datos/semillas";
