import type { Unidad } from "@/modulos/catalogos";
import type { Entidad, EntidadDeSucursal, FechaISO, Moneda } from "@/nucleo/tipos";

/* ------------------------------------------------------------------ prospectos */

/** Etapas del embudo, en orden; `PERDIDO` queda fuera del avance (decisión 15). */
export type EtapaProspecto =
  "NUEVO" | "CONTACTADO" | "COTIZADO" | "NEGOCIACION" | "GANADO" | "PERDIDO";

export type OrigenProspecto =
  "REFERIDO" | "SITIO_WEB" | "LLAMADA" | "EXPOSICION" | "REDES" | "CARTERA";

export type TipoActividad = "LLAMADA" | "CORREO" | "VISITA" | "WHATSAPP" | "REUNION";

export interface ActividadProspecto {
  fecha: FechaISO;
  tipo: TipoActividad;
  nota: string;
}

export interface Prospecto extends EntidadDeSucursal {
  empresa: string;
  contacto: string;
  telefono?: string;
  correo?: string;
  origen: OrigenProspecto;
  etapa: EtapaProspecto;
  valorEstimado: number;
  vendedorId: string;
  clienteId?: string;
  actividad: ActividadProspecto[];
  fechaCierre?: FechaISO;
  motivoPerdida?: string;
}

/* ------------------------------------------------------------------ documentos de venta */

/** Partida de una cotización, un pedido o una factura (decisión 2). */
export interface PartidaVenta {
  productoId?: string;
  descripcion: string;
  cantidad: number;
  unidad: Unidad;
  precioUnitario: number;
  /** Porcentaje de 0 a 100. */
  descuento: number;
}

/** Importes de un documento: `total = (subtotal − descuento) + iva`, ya redondeados. */
export interface TotalesDocumento {
  subtotal: number;
  descuento: number;
  iva: number;
  total: number;
}

/** Lo que comparten cotizaciones, pedidos y facturas: siempre en MXN (decisión 17). */
export interface DocumentoVenta extends EntidadDeSucursal, TotalesDocumento {
  folio: string;
  fecha: FechaISO;
  vendedorId: string;
  partidas: PartidaVenta[];
  /** Fracción: `TASA_IVA`, 0.08 o 0. */
  tasaIva: number;
  notas?: string;
}

export type EstadoCotizacion = "BORRADOR" | "ENVIADA" | "ACEPTADA" | "RECHAZADA";

/** Estado que se muestra: "vencida" se deriva de la vigencia si sigue enviada. */
export type EstadoVisibleCotizacion = EstadoCotizacion | "VENCIDA";

export interface Cotizacion extends DocumentoVenta {
  /** Cliente o prospecto: al menos uno. */
  clienteId?: string;
  prospectoId?: string;
  vigencia: FechaISO;
  estado: EstadoCotizacion;
  motivoRechazo?: string;
}

export type EstadoPedido = "ABIERTO" | "FACTURADO" | "CANCELADO";

export interface Pedido extends DocumentoVenta {
  clienteId: string;
  cotizacionId?: string;
  fechaEntrega?: FechaISO;
  referenciaCliente?: string;
  estado: EstadoPedido;
  facturaId?: string;
}

export type EstadoFactura = "VIGENTE" | "CANCELADA";

export interface FacturaVenta extends DocumentoVenta {
  serie: string;
  clienteId: string;
  pedidoId?: string;
  moneda: Moneda;
  /** UUID ficticio: el timbrado es simulado. */
  uuid: string;
  estado: EstadoFactura;
}

/* ------------------------------------------------------------------ metas e historial */

/** Meta mensual de un vendedor para un año (decisión 1). */
export interface MetaVendedor extends Entidad {
  vendedorId: string;
  anio: number;
  metaMensual: number;
}

/**
 * Venta agregada de un mes anterior al corte (decisión 8). `facturado` y
 * `pedidos` son importes con IVA (decisión 12); `facturas` es un conteo.
 */
export interface VentaHistorica extends EntidadDeSucursal {
  mes: string;
  vendedorId: string;
  clienteId?: string;
  facturado: number;
  facturas: number;
  pedidos: number;
}

/* ------------------------------------------------------------------ solicitudes de cliente */

export interface PartidaSolicitud {
  numero: number;
  descripcion: string;
  cantidad: number;
  unidad: Unidad;
  urgente: boolean;
  fechaRequerida: FechaISO;
}

export interface SolicitudCotizacion extends EntidadDeSucursal {
  folio: string;
  clienteId: string;
  fecha: FechaISO;
  vigencia: FechaISO;
  partidas: PartidaSolicitud[];
}

/** Lo que se captura por partida al cotizar una solicitud (decisión 13). */
export interface EntradaLineaSolicitud {
  marca: string;
  modelo: string;
  proveedor: string;
  tiempoEntrega: string;
  costoUnitario: number;
  impuestoImportacion: number;
  impuestoProducto: number;
  costoEnvio: number;
}

export interface LineaCotizacionSolicitud extends EntradaLineaSolicitud {
  numeroPartida: number;
  cantidad: number;
}

export interface CotizacionSolicitud extends EntidadDeSucursal {
  solicitudId: string;
  fecha: FechaISO;
  moneda: Moneda;
  /** Pesos por dólar, capturado a mano; 1 en MXN. */
  tipoCambio: number;
  /** Fracción en [0, 1). */
  margen: number;
  /** Fracción. */
  tasaIva: number;
  lineas: LineaCotizacionSolicitud[];
}

/** Estado de una solicitud (decisión 14): cotizada, perdida, urgente o a tiempo. */
export type EstadoSolicitud = "COTIZADA" | "PERDIDA" | "URGENTE" | "A_TIEMPO";
