import type { EntidadDeSucursal, MomentoISO } from "../tipos";

export type EstadoAutorizacion = "PENDIENTE" | "AUTORIZADA" | "RECHAZADA" | "CANCELADA";

export interface PasoAutorizacion {
  permiso: string;
  etiqueta: string;
  decision?: "AUTORIZAR" | "RECHAZAR";
  resueltoPor?: string;
  resueltoEn?: MomentoISO;
  comentario?: string;
}

export interface Autorizacion extends EntidadDeSucursal {
  /** `AUT-AAAA-NNNN`. */
  folio: string;
  /** `"<modulo>.<nombre>"`, p. ej. `"inmuebles.excepcion-de-precio"`. */
  tipo: string;
  titulo: string;
  detalle: string;
  importe?: number;
  origen: { id: string; ruta: string; etiqueta: string };
  solicitadaPor: string;
  motivo: string;
  pasos: PasoAutorizacion[];
  estado: EstadoAutorizacion;
}

/**
 * Autorización de demostración que declara un módulo: el núcleo le asigna id,
 * folio y fechas al sembrar; la sucursal la fija el módulo.
 */
export type SemillaAutorizacion = Omit<
  Autorizacion,
  "id" | "folio" | "creadoEn" | "actualizadoEn"
>;
