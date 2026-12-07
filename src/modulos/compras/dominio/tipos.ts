import type { Unidad } from "@/modulos/catalogos";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/* ------------------------------------------------------------------ requisiciones */

/** Decisión 13: borrador → solicitada → aprobada o rechazada; aprobada → ordenada. */
export type EstadoRequisicion =
  "BORRADOR" | "SOLICITADA" | "APROBADA" | "RECHAZADA" | "ORDENADA";

export type AccionRequisicion = "SOLICITAR" | "APROBAR" | "RECHAZAR" | "ORDENAR";

/** Lo que se pide: un producto del catálogo o una descripción libre. */
export interface PartidaRequisicion {
  productoId?: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: number;
}

/** Momento y usuario de cada cambio de estado. */
export interface TransicionRequisicion {
  accion: AccionRequisicion;
  estado: EstadoRequisicion;
  momento: MomentoISO;
  usuarioId: string;
}

export interface Requisicion extends EntidadDeSucursal {
  /** "REQ-AAAA-NNNN", único en toda la colección. */
  folio: string;
  solicitanteId: string;
  proyectoId?: string;
  fecha: FechaISO;
  fechaRequerida: FechaISO;
  partidas: PartidaRequisicion[];
  estado: EstadoRequisicion;
  notas?: string;
  motivoRechazo?: string;
  /** La orden generada al ordenarla. */
  ordenId?: string;
  transiciones: TransicionRequisicion[];
}

/* ------------------------------------------------------------------ órdenes */

export interface PartidaOrden {
  /** Id de la partida dentro de su orden ("p1", "p2"…): lo usan las recepciones. */
  id: string;
  productoId?: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: number;
  /** Sin IVA, en MXN (decisión 18). */
  costoUnitario: number;
  /** Invariante (decisión 14): la suma de lo recibido en sus recepciones. */
  cantidadRecibida: number;
}

/**
 * Orden de compra a un proveedor, que se recibe en un almacén. El estado se
 * deriva de lo recibido (decisión 5); solo `cancelada` se guarda. El IVA se
 * guarda: en las sembradas es el de su cuenta y en las nuevas sale de `TASA_IVA`.
 */
export interface OrdenCompra extends EntidadDeSucursal {
  /** "OC-AAAA-NNNN", único en toda la colección. */
  folio: string;
  proveedorId: string;
  almacenId: string;
  proyectoId?: string;
  requisicionId?: string;
  fecha: FechaISO;
  fechaEntrega?: FechaISO;
  partidas: PartidaOrden[];
  iva: number;
  /** La cuenta por pagar creada al registrar la factura del proveedor (decisión 6). */
  cuentaPorPagarId?: string;
  cancelada: boolean;
  emitidaPor: string;
  notas?: string;
}

export type EstadoOrden = "EMITIDA" | "RECIBIDA_PARCIAL" | "RECIBIDA" | "CANCELADA";

export interface LineaRecepcion {
  partidaId: string;
  cantidad: number;
}

/** Una entrega del proveedor: cuánto llegó de cada partida, en el almacén de la orden. */
export interface Recepcion extends EntidadDeSucursal {
  ordenId: string;
  almacenId: string;
  fecha: FechaISO;
  lineas: LineaRecepcion[];
  recibidoPor: string;
  notas?: string;
}

export interface TotalesOrden {
  subtotal: number;
  iva: number;
  total: number;
}

/** Lo que falta de una partida, en cantidad y en importe sin IVA. */
export interface PendientePartida {
  partidaId: string;
  pendiente: number;
  importe: number;
}
