import type { Unidad } from "@/modulos/catalogos";
import type {
  EstadoOrden,
  EtapaDePedido,
  FuenteDeAviso,
  NivelDeScore,
} from "@/modulos/compras";
import type {
  EstadoCuenta,
  EstadoDiscrepancia,
  MetodoPago,
  TipoDocumentoProveedor,
} from "@/modulos/finanzas";
import type {
  DisposicionDano,
  EstadoCargo,
  EstatusDano,
  PestanaDano,
  TipoDano,
} from "@/modulos/inventario";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Lo que ve el proveedor en su portal (decisión 10 del sub-plan 10c): cada
 * fila es una proyección con campos explícitos. Nunca lleva proyecto, obra,
 * almacén, sucursal, quién emitió o registró, notas internas, evidencia,
 * `usuarioId`, el costo de lista de la empresa, la clase A, B o C ni el
 * precio contra lista del scorecard.
 */

/* ------------------------------------------------------------------ pedidos */

/** Estado de pago de un pedido, con la regla `toPagoEstatus` de foly (decisión 8). */
export type EstadoDePago = "SIN_FACTURA" | "PENDIENTE" | "PAGADO";

/** De dónde sale la fecha de entrega que se muestra. */
export type TipoDeEntrega = "COMPROMETIDA" | "ESTIMADA" | "SIN_FECHA";

export interface EntregaDePedido {
  tipo: TipoDeEntrega;
  /** `null` solo en «Sin fecha». */
  fecha: FechaISO | null;
}

/** La etapa del pedido, solo con `pedidos-y-backorder` prendida. */
export interface EtapaDeFila {
  etapa: EtapaDePedido;
  etiqueta: string;
  /** La última fecha estimada de llegada. */
  eta: FechaISO;
  /** Días de retraso de `retrasoEnDias` del 10b. */
  retraso: number;
}

export interface FilaDePedido {
  id: string;
  folio: string;
  fecha: FechaISO;
  piezasPedidas: number;
  piezasRecibidas: number;
  piezasPendientes: number;
  /** Con IVA. */
  total: number;
  estado: EstadoOrden;
  abierto: boolean;
  estadoDePago: EstadoDePago;
  entrega: EntregaDePedido;
  /** Sin valor con `pedidos-y-backorder` apagada. */
  seguimiento?: EtapaDeFila;
}

export interface PartidaDePedido {
  id: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: number;
  recibida: number;
  pendiente: number;
  /** Sin IVA. */
  costoUnitario: number;
  /** Cantidad por costo, sin IVA. */
  importe: number;
  /** Lo pendiente por su costo, sin IVA. */
  importePendiente: number;
}

/** Una entrada de la bitácora del pedido, sin quién la capturó. */
export interface AvisoDeBitacora {
  momento: MomentoISO;
  fuente: FuenteDeAviso;
  texto: string;
  etapa?: EtapaDePedido;
  eta?: FechaISO;
}

export interface DetalleDePedido extends FilaDePedido {
  fechaEntrega?: FechaISO;
  subtotal: number;
  iva: number;
  partidas: PartidaDePedido[];
  /** De la más reciente a la más antigua; vacía sin seguimiento. */
  bitacora: AvisoDeBitacora[];
  /** Abierto y con seguimiento: el proveedor puede avisar. */
  avisable: boolean;
  /** Las etapas que puede avisar (decisión 9); puede estar vacía aun siendo avisable. */
  etapasAvisables: EtapaDePedido[];
}

/* ------------------------------------------------------------------ catálogo */

export interface FilaDeCatalogo {
  productoId: string;
  /** Sin valor si el producto ya no está en el catálogo. */
  clave?: string;
  descripcion: string;
  unidad: Unidad;
  /** Costo pactado en su orden más reciente, sin IVA. */
  ultimoCosto: number;
  piezasPedidas: number;
  piezasRecibidas: number;
  ultimaOrden: FechaISO;
}

/* ------------------------------------------------------------------ facturas */

export interface FilaDeFactura {
  id: string;
  folio: string;
  fechaEmision: FechaISO;
  fechaVencimiento?: FechaISO;
  total: number;
  pagado: number;
  saldo: number;
  estado: EstadoCuenta;
  /** Folio de la orden de compra de origen. */
  folioOrden?: string;
}

/** Un pago que le hicimos al proveedor. */
export interface FilaDeCobro {
  id: string;
  fecha: FechaISO;
  monto: number;
  metodo: MetodoPago;
  referencia?: string;
  folioFactura: string;
}

export interface DocumentoDelPedido {
  id: string;
  tipo: TipoDocumentoProveedor;
  folio: string;
  fecha: FechaISO;
  total: number;
}

/** Lo facturado contra lo recibido de un pedido (decisión 12). */
export interface FacturacionDePedido {
  ordenId: string;
  folio: string;
  facturado: number;
  notasDeCredito: number;
  recibido: number;
  diferencia: number;
  estado: EstadoDiscrepancia;
  documentos: DocumentoDelPedido[];
}

/* ------------------------------------------------------------------ daños */

export interface FilaDeDano {
  id: string;
  folio: string;
  fecha: FechaISO;
  /** Sin valor si el producto ya no está en el catálogo. */
  clave?: string;
  producto: string;
  piezas: number;
  costoUnitario: number;
  tipo: TipoDano;
  descripcion: string;
  disposicion: DisposicionDano;
  estatus: EstatusDano;
  cargo: number;
  estadoCargo: EstadoCargo;
}

export interface ResumenDeDanos {
  /** Daños no cancelados. */
  registros: number;
  piezas: number;
  /** Piezas por costo. */
  importe: number;
  cargoPendiente: number;
  cargoDescontado: number;
}

/* ------------------------------------------------------------------ estado de cuenta */

/** En el mismo día, los movimientos van en este orden (decisión 13). */
export type TipoDeMovimiento =
  "FACTURA" | "CARGO_PENDIENTE" | "PAGO" | "CARGO_DESCONTADO";

export interface MovimientoDeCuenta {
  id: string;
  fecha: FechaISO;
  tipo: TipoDeMovimiento;
  referencia: string;
  /** Lo que suma al saldo a favor del proveedor (facturas). */
  aFavor: number;
  /** Lo que resta (pagos y cargos pendientes). */
  enContra: number;
  /** Lo que se muestra sin mover el saldo (cargos ya descontados). */
  informativo: number;
  /** Saldo corrido después del movimiento. */
  saldo: number;
}

export interface EstadoDeCuentaDeProveedor {
  movimientos: MovimientoDeCuenta[];
  facturado: number;
  pagado: number;
  cargosPendientes: number;
  cargosDescontados: number;
  saldoFinal: number;
}

/* ------------------------------------------------------------------ inicio */

export interface ResumenDelInicio {
  /** Saldo de sus facturas no canceladas. */
  cobrosPendientes: number;
  /** Cargos pendientes por daños; sin valor si no se conocen. */
  cargos?: number;
  /** Cobros pendientes menos cargos, sin piso en cero. */
  totalACobrar: number;
  articulosPendientes: number;
  /** Sin IVA. */
  valorPendiente: number;
}

export interface PedidoProgramado {
  id: string;
  folio: string;
  piezasPendientes: number;
  retraso: number;
}

export interface EntregaProgramada {
  fecha: FechaISO;
  tipo: Exclude<TipoDeEntrega, "SIN_FECHA">;
  atrasada: boolean;
  pedidos: PedidoProgramado[];
}

/** El scorecard del proveedor sin clase ni precio contra lista (decisión 10). */
export interface VistaDeScorecard {
  score: number;
  nivel: NivelDeScore;
  puntualidad: number;
  cumplimiento: number;
  /** `null` sin dato: la pantalla dice «Sin dato», nunca 0 %. */
  tasaDeDanos: number | null;
  textoTasaDeDanos: string;
  merma: number;
  tolerancia: number;
  alertas: string[];
}

/* ------------------------------------------------------------------ lectura */

export interface ProveedorDelPortal {
  id: string;
  nombre: string;
}

/** Todo lo que pintan las pantallas del portal, ya recortado al proveedor. */
export interface DatosDelPortal {
  proveedor: ProveedorDelPortal;
  /** Sus pedidos, del más reciente al más antiguo, cada uno con su detalle. */
  pedidos: DetalleDePedido[];
  catalogo: FilaDeCatalogo[];
  facturas: FilaDeFactura[];
  cobros: FilaDeCobro[];
  /** Sin valor con `discrepancias-de-facturas` apagada. */
  facturacion?: FacturacionDePedido[];
  /** Sus daños por pestaña del 10 (`filtrarDanos`); sin valor con `mercancia-danada` apagada. */
  danos?: Readonly<Record<PestanaDano, FilaDeDano[]>>;
  resumenDeDanos?: ResumenDeDanos;
  estadoDeCuenta: EstadoDeCuentaDeProveedor;
  inicio: ResumenDelInicio;
  entregas: EntregaProgramada[];
  cobrosProximos: FilaDeFactura[];
  /** Sin valor si la solución está apagada o el proveedor no tiene scorecard. */
  scorecard?: VistaDeScorecard;
}

/** Las soluciones que el portal consulta: una apagada ni se lee. */
export interface OpcionesDelPortal {
  pedidosYBackorder: boolean;
  mercanciaDanada: boolean;
  discrepanciasDeFacturas: boolean;
  scorecardDeProveedores: boolean;
}
