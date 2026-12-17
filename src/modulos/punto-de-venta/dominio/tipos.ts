import type { FormaDeCobro } from "@/modulos/finanzas";
import type { Entidad, EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Tipos del punto de venta (sub-plan 14 del catálogo 88). Las ventas son
 * pedidos y facturas de `ventas` y los cobros, pagos de `finanzas` (decisión
 * 46 del paraguas): aquí solo vive lo propio de la caja, la báscula y los
 * traspasos entre sucursales.
 */

/** Caja de una sucursal; con `usuarioId` solo la abre esa persona (decisión 7). */
export interface Caja extends EntidadDeSucursal {
  nombre: string;
  usuarioId?: string;
  limiteDeEfectivo: number;
}

export type EstadoDeSesion = "ABIERTA" | "CERRADA";

/** Efectivo contado al cortar: piezas por denominación y dólares. */
export interface ConteoDeEfectivo {
  /** Denominación como texto ("1000", "0.5") -> piezas contadas. */
  piezas: Record<string, number>;
  /** Dólares contados, en USD. */
  dolares: number;
}

export interface CorteFinal {
  esperado: number;
  contado: number;
  /** Contado − esperado: negativa si faltó. */
  diferencia: number;
  conteo: ConteoDeEfectivo;
  notas?: string;
}

/** Turno de un cajero en una caja: de la apertura al corte final. */
export interface SesionDeCaja extends EntidadDeSucursal {
  cajaId: string;
  cajeroId: string;
  fecha: FechaISO;
  fondoInicial: number;
  /** Paridad del día: pesos por dólar. */
  tipoCambio: number;
  estado: EstadoDeSesion;
  abiertaEn: MomentoISO;
  cerradaEn?: MomentoISO;
  corte?: CorteFinal;
}

export type TipoDeMovimientoDeCaja = "VENTA" | "RETIRO" | "CORTE_PARCIAL";

/** Dinero que entra o sale de la caja durante un turno. */
export interface MovimientoDeCaja extends EntidadDeSucursal {
  sesionId: string;
  tipo: TipoDeMovimientoDeCaja;
  /** Solo en las ventas: la forma en que se cobró. */
  forma?: FormaDeCobro;
  monto: number;
  ventaId?: string;
  pagoId?: string;
  referencia: string;
  registradoEn: MomentoISO;
  registradoPor: string;
}

export type CanalDeVenta = "MOSTRADOR" | "VENTA_RAPIDA";

export type EstadoDeVentaDeMostrador = "COBRADA" | "POR_COBRAR";

/** Venta de contado o por cobrar hecha desde la caja; su documento es un pedido facturado. */
export interface VentaDeMostrador extends EntidadDeSucursal {
  /** `VM-AAAA-NNNN`. */
  folio: string;
  fecha: FechaISO;
  sesionId: string;
  cajeroId: string;
  canal: CanalDeVenta;
  clienteId: string;
  pedidoId: string;
  facturaId: string;
  cuentaId: string;
  almacenId: string;
  total: number;
  pagoId?: string;
  ticketId?: string;
  estado: EstadoDeVentaDeMostrador;
  pesoTeorico?: number;
  pesoReal?: number;
  puntosCanjeados?: number;
}

/** Equivalencias de un producto por su unidad de venta (decisión 10). */
export interface PesoDeProducto extends Entidad {
  productoId: string;
  kgPorPieza: number;
  metrosPorPieza?: number;
}

export type EstadoDeTraspaso = "EN_TRANSITO" | "RECIBIDO";

/** Traspaso en dos tiempos entre los almacenes de mostrador de dos sucursales (decisión 16). */
export interface TraspasoEntreSucursales extends Entidad {
  /** `TSU-AAAA-NNNN`. */
  folio: string;
  productoId: string;
  cantidad: number;
  costoUnitario: number;
  sucursalOrigenId: string;
  sucursalDestinoId: string;
  almacenOrigenId: string;
  almacenDestinoId: string;
  estado: EstadoDeTraspaso;
  enviadoEn: MomentoISO;
  recibidoEn?: MomentoISO;
  enviadoPor: string;
}
