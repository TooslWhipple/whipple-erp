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
  vendedoresDeSucursal,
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
  crearPedido,
  cuentaDeFactura,
  emitirFactura,
  fijarMeta,
  type EntradaPedido,
} from "./datos/servicios";

export {
  semillaFacturasVenta,
  semillaMetas,
  semillaPedidos,
  semillaVentasHistoricas,
} from "./datos/semillas";

/*
 * Cliente 360, agenda y avisos por WhatsApp (sub-plan 08 del catálogo 88):
 * para la ficha 360 de `catalogos`, el copiloto (18) y el recorrido de demo.
 */

export {
  CATEGORIAS_DE_AGENDA,
  ETIQUETA_CATEGORIA_AGENDA,
  ETIQUETA_PRIORIDAD,
  PRIORIDADES_DE_AGENDA,
  TONO_PRIORIDAD,
  armarAgenda,
  claveDeActividad,
  resumenDeAgenda,
  type ActividadDeAgenda,
  type AgendaDelDia,
  type AlcanceDeAgenda,
  type CategoriaDeAgenda,
  type ClienteDeAgenda,
  type EntradaDeAgenda,
  type PrioridadDeAgenda,
  type ResumenDeAgenda,
} from "./dominio/agenda";

export {
  ETIQUETA_ESTADO_DE_AVISO,
  ETIQUETA_EVENTO_DE_AVISO,
  EVENTOS_DE_AVISO,
  VARIABLES_DE_AVISO,
  motivoSinEnvio,
  type AvisoWhatsapp,
  type EstadoDeAviso,
  type EventoDeAviso,
  type PlantillaDeAviso,
} from "./dominio/avisos";

export {
  DIAS_TOPE_SIN_CONTACTO,
  diasSinContactoDeCliente,
  fechasDeContacto,
  ultimoContactoDeCliente,
  type ContactoDeCliente,
} from "./dominio/contactos";

export {
  DIAS_AVISO_RECOMPRA,
  DIAS_GRACIA_RECOMPRA,
  ETIQUETA_ESTADO_RECOMPRA,
  cicloDeRecompra,
  type CicloDeRecompra,
  type EstadoDeRecompra,
} from "./dominio/recompra";

export { ETIQUETA_ACTIVIDAD, TIPOS_ACTIVIDAD } from "./dominio/prospectos";

export {
  repoActividadesHechas,
  repoAvisos,
  repoContactosDeCliente,
  repoPlantillasDeAviso,
} from "./datos/repositorios-comercial";

export {
  descartarAviso,
  editarAviso,
  enviarAviso,
  guardarPlantilla,
  marcarActividadHecha,
  proponerAvisoDeCotizacion,
  proponerAvisoDeSeguimiento,
  registrarContactoDeCliente,
  type EntradaContactoDeCliente,
} from "./datos/servicios-comercial";

export { agendaDelDia } from "./datos/agenda";

/* Umbrales y ritmo del equipo para los copilotos (sub-plan 18 del catálogo 88). */

export { DIAS_COTIZACION_POR_VENCER } from "./alertas";

export { DIAS_ENTREGA_ATRASADA_MAXIMO, DIAS_ENTREGA_PROXIMA } from "./dominio/agenda";

export {
  kpisEquipo,
  metaDe,
  periodosDelMes,
  ritmoDeVendedor,
} from "./vendedores/agregados";

/*
 * Comercial (sub-plan 13 del catálogo 88): lo que leen las licitaciones (13b),
 * el punto de venta (14) y la ficha de Cliente 360. Las pantallas no salen de
 * aquí; las cargan sus páginas.
 */

export {
  MARGEN_OBJETIVO,
  MARGEN_PISO,
  TIPO_DE_CAMBIO_POR_OMISION,
  precioDeReferencia,
} from "./dominio/cotizador";

export {
  TIPO_AUTORIZACION_DESCUENTO,
  tipoDeVentaDeCliente,
  type TipoDeVenta,
} from "./dominio/descuentos";

export {
  departamentoDeProducto,
  mejorPromocion,
  type ContextoDePromocion,
  type PartidaPromocionable,
  type Promocion,
} from "./dominio/promociones";

export { fechaDeCaducidad, valorDeCanje } from "./dominio/puntos";

export { repoPromociones } from "./datos/repositorios-promociones-y-puntos";

export {
  acumularPuntos,
  canjearPuntos,
  reglasDePuntos,
  saldoDePuntos,
} from "./datos/servicios-puntos";

export { solicitarDescuento } from "./datos/servicios-descuentos";
