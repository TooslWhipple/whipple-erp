import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Tipos de la operación de plazas (sub-plan 12): servicio a clientes,
 * comisiones del equipo comercial y campañas de origen de prospectos.
 */

// --- Servicio a clientes ---------------------------------------------------

export type TipoDeCaso =
  "FALLA" | "FUGA" | "DANO" | "ACLARACION_FACTURA" | "CONSULTA" | "OTRO";

export type PrioridadDeCaso = "ALTA" | "MEDIA" | "BAJA";

export type EstatusDeCaso = "RECIBIDO" | "EN_ATENCION" | "RESUELTO" | "CERRADO";

export type CanalDeCaso = "TELEFONO" | "CORREO" | "WHATSAPP" | "PRESENCIAL" | "PORTAL";

export interface EventoDeCaso {
  momento: MomentoISO;
  usuarioId: string;
  texto: string;
}

/** Un caso que abre un locatario sobre su local o su plaza. */
export interface CasoDeServicio extends EntidadDeSucursal {
  /** CAS-AAAA-NNNN. */
  folio: string;
  plazaId: string;
  localId?: string;
  clienteId: string;
  tipo: TipoDeCaso;
  prioridad: PrioridadDeCaso;
  canal: CanalDeCaso;
  estatus: EstatusDeCaso;
  descripcion: string;
  abiertoEl: MomentoISO;
  primeraRespuestaEl?: MomentoISO;
  resueltoEl?: MomentoISO;
  cerradoEl?: MomentoISO;
  /** 1 a 5, obligatoria al cerrar. */
  calificacion?: number;
  /** La orden de mantenimiento a la que se escaló. */
  ordenId?: string;
  /** La cuenta por cobrar de una aclaración de factura. */
  cuentaId?: string;
  bitacora: EventoDeCaso[];
}

// --- Comisiones -------------------------------------------------------------

export type ConceptoDeComision = "ASESOR" | "BONO_SIN_EXCEPCION" | "MANDO_MEDIO";

/** Porcentajes del equipo comercial de una sucursal (una fila por sucursal). */
export interface EsquemaDeComisiones extends EntidadDeSucursal {
  asesorPct: number;
  bonoSinExcepcionPct: number;
  mandoMedioPct: number;
  /** Ids de los usuarios que cobran como mando medio. */
  mandosMedios: string[];
}

/** Foto fija de una comisión: cambiar el esquema no la recalcula. */
export interface Comision extends EntidadDeSucursal {
  contratoId: string;
  usuarioId: string;
  concepto: ConceptoDeComision;
  base: number;
  porcentaje: number;
  monto: number;
  generadaEl: FechaISO;
  pagadaEl?: FechaISO;
}

// --- Campañas ---------------------------------------------------------------

/** Por dónde llegó un prospecto de renta; propio de inmuebles, no el de ventas. */
export type OrigenDeProspecto =
  "REFERIDO" | "SITIO_WEB" | "LLAMADA" | "REDES" | "BROKER" | "EVENTO";

export interface Campana extends EntidadDeSucursal {
  nombre: string;
  canal: OrigenDeProspecto;
  inicio: FechaISO;
  fin?: FechaISO;
  inversion: number;
}
