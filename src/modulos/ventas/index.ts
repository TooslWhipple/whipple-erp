/*
 * API pública de `ventas` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  ActividadProspecto,
  Cotizacion,
  CotizacionSolicitud,
  DocumentoVenta,
  EntradaLineaSolicitud,
  EstadoCotizacion,
  EstadoFactura,
  EstadoPedido,
  EstadoSolicitud,
  EstadoVisibleCotizacion,
  EtapaProspecto,
  FacturaVenta,
  LineaCotizacionSolicitud,
  MetaVendedor,
  OrigenProspecto,
  PartidaSolicitud,
  PartidaVenta,
  Pedido,
  Prospecto,
  SolicitudCotizacion,
  TipoActividad,
  TotalesDocumento,
  VentaHistorica,
} from "./dominio/tipos";

export {
  ETIQUETA_ESTADO_COTIZACION,
  ETIQUETA_ESTADO_FACTURA,
  ETIQUETA_ESTADO_PEDIDO,
  TONO_ESTADO_COTIZACION,
  TONO_ESTADO_FACTURA,
  TONO_ESTADO_PEDIDO,
  estadoVisibleCotizacion,
  importePartida,
  totalesDeDocumento,
} from "./dominio/documentos";

export {
  ETAPAS_PROSPECTO,
  ETIQUETA_ETAPA,
  embudoProspectos,
  tasaDeCierre,
} from "./dominio/prospectos";

export {
  calcularLinea,
  estadoDeSolicitud,
  totalesDeCotizacionSolicitud,
} from "./dominio/solicitudes";

export {
  clientesPrincipales,
  facturacionYPedidosPorCliente,
  mesDeCorte,
  metaDelEquipo,
  pedidosSinFacturar,
  resumenDeVentas,
  ritmoContraMeta,
  ticketPromedio,
  variacion,
  ventaMensualContraMeta,
  ventasPorAnio,
  ventasPorMes,
  ventasPorTrimestre,
  ventasPorVendedor,
  type FacturacionDeCliente,
  type FilaVentaContraMeta,
  type PedidoSinFacturar,
} from "./dominio/reportes";

export {
  repoCotizaciones,
  repoCotizacionesSolicitud,
  repoFacturasVenta,
  repoMetas,
  repoPedidos,
  repoProspectos,
  repoSolicitudes,
  repoVentasHistoricas,
} from "./datos/repositorios";

export {
  cancelarFactura,
  cuentaDeFactura,
  emitirFactura,
  fijarMeta,
} from "./datos/servicios";

export {
  semillaFacturasVenta,
  semillaMetas,
  semillaPedidos,
  semillaVentasHistoricas,
} from "./datos/semillas";
