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
  efectivoNetoAlDia,
  fraccionVencida,
  kpisCartera,
  saldoCarteraAlDia,
  terceroDeCuenta,
  type KpisCartera,
} from "./dominio/cartera";

export {
  bancosParaCuenta,
  nombreDeBanco,
  saldoAlDia,
  saldoBancosAlDia,
  saldoDeCuenta,
  saldosDiarios,
} from "./dominio/bancos";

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

/* Pagos STP, liga de pago y conciliación (sub-plan 07 del catálogo 88). */

export {
  type AplicacionDeDeposito,
  type ClabeDeCliente,
  type DepositoBancario,
  type EstadoDeposito,
  type MetodoIdentificacion,
  type OrigenDeposito,
} from "./dominio/conciliacion";

export {
  estadoDeLiga,
  montoAPagarDeLiga,
  urlDeLiga,
  type EstadoLiga,
  type LigaDePago,
} from "./dominio/liga";

export { repoClabes, repoDepositos, repoLigasDePago } from "./datos/repositorios-pagos";

export {
  aplicarDeposito,
  cancelarLigaDePago,
  clabeDeCliente,
  conciliarDepositos,
  crearLigaDePago,
  enviarLigaDePago,
  pagarLigaDeDemostracion,
  type ResumenConciliacion,
} from "./datos/servicios-pagos";

/* Discrepancias de facturas (sub-plan 07): sin nada que importe compras (decisión 14). */

export {
  ETIQUETA_ESTADO_DISCREPANCIA,
  ETIQUETA_ESTATUS_DISCREPANCIA,
  ETIQUETA_TIPO_DOCUMENTO,
  TONO_ESTADO_DISCREPANCIA,
  TONO_ESTATUS_DISCREPANCIA,
  UMBRAL_DISCREPANCIA,
  documentosLigables,
  estadoDeDiscrepancia,
  hayDiscrepanciaAbierta,
  resumenDeFacturacion,
  type DocumentoDeProveedor,
  type EstadoDiscrepancia,
  type EstatusDiscrepancia,
  type OrdenParaDocumento,
  type ResumenDeFacturacion,
  type TipoDocumentoProveedor,
} from "./dominio/discrepancias";

export { repoDocumentosDeProveedor } from "./datos/repositorios-discrepancias";

export {
  capturarNotaDeCredito,
  ligarFacturaAOrden,
  quitarDocumento,
  solicitarNotaDeCredito,
  type DatosNotaDeCredito,
} from "./datos/servicios-discrepancias";

/* Cierre diario del asesor (sub-plan 07; diseño propio, por validar con Allan). */

export {
  diferenciaDeEfectivo,
  esCobroDeAsesor,
  esperadoPorMetodo,
  totalEsperado,
  type CierreDiario,
  type EsperadoPorMetodo,
  type EstadoCierre,
} from "./dominio/cierres";

export { repoCierresDiarios } from "./datos/repositorios-cierres";

export {
  cerrarDia,
  integrarCierre,
  reabrirCierre,
  type EntradaCierre,
} from "./datos/servicios-cierres";

/* Cobranza multiforma y tickets (sub-plan 07; diseño propio, por validar con Allan). */

export {
  ETIQUETA_FORMA_DE_COBRO,
  FORMAS_DE_COBRO,
  cambioDeEfectivo,
  validarCobro,
  type DatosDeCobro,
  type FormaDeCobro,
  type Validacion,
} from "./dominio/cobro";

export { type TicketDeCobro } from "./dominio/ticket";

export { repoTickets } from "./datos/repositorios-cobranza";

export {
  registrarCobroConTicket,
  reimprimirTicket,
  type EntradaCobroMultiforma,
} from "./datos/servicios-cobranza";

export {
  COBRO_VACIO,
  datosDeFormulario,
  FORMA_DE_COBRO_VACIA,
  type CamposDeFormaDeCobro,
  type CobroFormulario,
} from "./cobranza/esquemas";

/* Crédito: líneas y solicitudes (sub-plan 09 del catálogo 88; diseño propio, por validar con Allan). */

export {
  DIAS_DE_EXCEPCION,
  ETIQUETA_SEMAFORO,
  TIPO_EXCEPCION_DE_CREDITO,
  TONO_SEMAFORO,
  rutaDeEstadoDeCuenta,
  type EstadoLinea,
  type LineaDeCredito,
  type ResumenDeCredito,
  type SemaforoDeCredito,
} from "./dominio/credito";

export { repoLineasDeCredito } from "./datos/repositorios-credito";

/* Estado de cuenta del cliente (sub-plan 09); lo lee el portal del cliente (12b). */

export {
  estadoDeCuentaDeCliente,
  type EstadoDeCuentaCliente,
  type MovimientoDeEstado,
  type TipoMovimientoEstado,
} from "./dominio/estado-de-cuenta";

export {
  enviarEstadoDeCuenta,
  exigirCreditoDeVenta,
  resumenDeCreditoDeCliente,
} from "./datos/servicios-credito";

/* Cobranza automática (sub-plan 09 del catálogo 88). */

export {
  ETIQUETA_ETAPA_GESTION,
  TONO_ETAPA_GESTION,
  etapaDeGestion,
  evaluarReglas,
  tableroDeCartera,
  type EnvioDeCobranza,
  type EstadoEnvio,
  type EtapaDeGestion,
  type ReglaDeCobranza,
  type TarjetaDeCartera,
} from "./dominio/cobranza";

export {
  repoEnviosCobranza,
  repoReglasCobranza,
} from "./datos/repositorios-cobranza-automatica";

export {
  ejecutarCobranza,
  textoDeResumenCobranza,
  type ResultadoCobranza,
} from "./datos/servicios-cobranza-automatica";

/* Hojas de recuperación (sub-plan 09 del catálogo 88; la parte de saldo es diseño propio). */

export {
  type CondicionRecibida,
  type EstadoHoja,
  type HojaDeRecuperacion,
  type OrigenHoja,
  type TipoHoja,
} from "./dominio/hojas-recuperacion";

export { repoHojasRecuperacion } from "./datos/repositorios-hojas";

/* Gestión fiscal (sub-plan 18b): el tercero de una factura del buzón SAT. */

export { terceroDeFactura } from "./dominio/buzon";
