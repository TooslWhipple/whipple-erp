import type { PartidaObra, Unidad } from "@/modulos/catalogos";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/*
 * Tipos del control de obra. El proyecto es el del módulo `proyectos` y el
 * contratista, un proveedor del catálogo (decisiones 1 y 2 del sub-plan).
 */

/** Renglón del presupuesto de un contrato; su importe se deriva (volumen × PU). */
export interface ConceptoObra {
  /** Único dentro del contrato ("c1", "c2"…); no depende del id del contrato. */
  id: string;
  clave: string;
  descripcion: string;
  unidad: Unidad;
  volumenContratado: number;
  /** Precio unitario en MXN, sin IVA. */
  precioUnitario: number;
}

/** Contrato de obra de un proyecto: una partida, un contratista y sus conceptos. */
export interface ContratoObra extends EntidadDeSucursal {
  /** "CO-<clave del proyecto>-NN", único en todo el ERP. */
  folio: string;
  proyectoId: string;
  partida: PartidaObra;
  /** Contratista: un proveedor del catálogo con `esContratista`. */
  proveedorId: string;
  conceptos: ConceptoObra[];
  inicioPlan: FechaISO;
  finPlan: FechaISO;
  /** Fracción (0-1) del monto que se pagó como anticipo; se amortiza en las estimaciones. */
  anticipoPct: number;
  /** Fracción (0-1) del importe bruto de cada estimación que se retiene como fondo de garantía. */
  fondoGarantiaPct: number;
  /** Licitación de la que nació, si se adjudicó desde una. */
  licitacionId?: string;
}

export type FaseCronograma =
  "DISENO" | "PRESUPUESTO" | "LICITACION" | "CONSTRUCCION" | "ENTREGA";

/** Actividad del cronograma de un proyecto (en construcción, ligada a un contrato). */
export interface ActividadCronograma extends EntidadDeSucursal {
  proyectoId: string;
  fase: FaseCronograma;
  titulo: string;
  inicioPlan: FechaISO;
  finPlan: FechaISO;
  inicioReal?: FechaISO;
  finReal?: FechaISO;
  /** Contrato que ejecuta la actividad (solo en la fase de construcción). */
  contratoObraId?: string;
}

export type EstadoCorte =
  "CAPTURADO" | "FIRMADO_SUPERVISOR" | "VALIDADO_PMO" | "RECHAZADO";

/** Volumen ejecutado de un concepto en el periodo (no el acumulado). */
export interface VolumenCorte {
  conceptoId: string;
  volumen: number;
}

/** Corte semanal de un contrato: lo ejecutado esa semana, firmado y luego validado. */
export interface CorteSemanal extends EntidadDeSucursal {
  contratoObraId: string;
  /** Lunes de la semana reportada. */
  semana: FechaISO;
  volumenes: VolumenCorte[];
  estado: EstadoCorte;
  /** Id del usuario que capturó. */
  capturadoPor: string;
  firmadoPor?: string;
  firmadoEn?: FechaISO;
  /** Id del usuario que validó o rechazó (control de obra). */
  validadoPor?: string;
  validadoEn?: FechaISO;
  /** Motivo del rechazo. */
  comentario?: string;
  /** Nota opcional de quien capturó. */
  nota?: string;
}

export type EstadoEstimacion =
  "REGISTRADA" | "VALIDADA_SUPERVISOR" | "AUTORIZADA_PMO" | "RECHAZADA";

/**
 * Estimación de pago del contratista: lo que ya ejecutó y quiere cobrar. El
 * residente la registra y firma; control de obra la autoriza o la rechaza.
 */
export interface EstimacionObra extends EntidadDeSucursal {
  contratoObraId: string;
  /** Consecutivo dentro del contrato. */
  numero: number;
  periodo: { desde: FechaISO; hasta: FechaISO };
  /** Volumen estimado en el periodo (no el acumulado). */
  volumenes: VolumenCorte[];
  estado: EstadoEstimacion;
  /** Volumen × precio unitario. */
  importeBruto: number;
  amortizacionAnticipo: number;
  fondoGarantia: number;
  /** Bruto menos amortización y fondo de garantía: lo que se paga (más IVA). */
  importeNeto: number;
  /** Id del usuario que la registró. */
  registradaPor: string;
  registradaEn: FechaISO;
  validadaPor?: string;
  /** Id del usuario que autorizó o rechazó. */
  autorizadaPor?: string;
  resueltaEn?: FechaISO;
  /** Motivo del rechazo o de la cancelación de la autorización. */
  comentario?: string;
  /** Nota opcional de quien registró. */
  nota?: string;
  /** Cuenta por pagar creada al autorizar (las históricas no la tienen). */
  cuentaPorPagarId?: string;
}

/** Canal por el que se manda (de forma simulada) una invitación a licitar. */
export type CanalInvitacion = "WHATSAPP" | "CORREO";

/** Renglón del catálogo que se licita: lo que se cotiza, sin precio. */
export interface ConceptoLicitacion {
  id: string;
  clave: string;
  descripcion: string;
  unidad: Unidad;
  volumen: number;
}

/** Envío (simulado) del catálogo a un proveedor. */
export interface InvitacionLicitacion {
  proveedorId: string;
  canal: CanalInvitacion;
  enviadaEl: FechaISO;
  /** "HH:mm". */
  hora: string;
  /** `RondaLicitacion.numero` a la que invita. */
  ronda: number;
}

/** Precio unitario (MXN) que un proveedor ofreció para un concepto del catálogo. */
export interface PrecioConcepto {
  conceptoId: string;
  precioUnitario: number;
}

/** Lo que un proveedor ofreció en una ronda (sin `monto`: no respondió). */
export interface PropuestaRonda {
  proveedorId: string;
  respondio: boolean;
  /** Con `precios`, es la suma de volumen × precio unitario del catálogo. */
  monto?: number;
  nota?: string;
  precios?: PrecioConcepto[];
  /** Quién capturó la respuesta: el contratista en su portal o control de obra a su nombre. */
  capturadaPor?: "CONTRATISTA" | "PMO";
  respondidaEl?: FechaISO;
}

/** Ronda de propuestas; de la 2 en adelante solo participan los que siguen compitiendo. */
export interface RondaLicitacion {
  numero: number;
  fecha: FechaISO;
  propuestas: PropuestaRonda[];
  /** Sin estado (las rondas históricas) cuenta como cerrada. */
  estado?: "ABIERTA" | "CERRADA";
}

export type EstadoLicitacion = "EN_CURSO" | "ADJUDICADA";

/** Proveedor sacado de la competencia al cierre de la ronda `ronda`. */
export interface DescarteLicitacion {
  proveedorId: string;
  ronda: number;
  motivo: string;
}

/** Licitación de una partida de obra, con su historial de rondas. */
export interface Licitacion extends EntidadDeSucursal {
  /** "LIC-<clave del proyecto>-NN", único en todo el ERP. */
  folio: string;
  proyectoId: string;
  partida: PartidaObra;
  /** Presupuesto base interno contra el que se compara la oferta. */
  presupuestoBase: number;
  invitados: string[];
  descartados: DescarteLicitacion[];
  rondas: RondaLicitacion[];
  estado: EstadoLicitacion;
  ganadorId?: string;
  montoAdjudicado?: number;
  motivoSeleccion?: string;
  adjudicadaPor?: string;
  adjudicadaEn?: FechaISO;
  /** Contrato de obra que nació de la adjudicación. */
  contratoObraId?: string;
  /** Catálogo de conceptos que se cotiza por precio unitario; vacío: se captura el total. */
  conceptos: ConceptoLicitacion[];
  invitaciones: InvitacionLicitacion[];
}

/** Semáforo de un índice o de una obra. */
export type Semaforo = "VERDE" | "AMARILLO" | "ROJO";
