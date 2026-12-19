import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import type { Entidad, EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/* Entidades de mantenimiento y activos (decisión 2 del sub-plan). */

/** Familia de un tipo de equipo: agrupa la flota y decide la pestaña Cilindros. */
export type FamiliaEquipo =
  "MAQUINARIA" | "GENERACION" | "BOMBEO" | "COMPRESION" | "CILINDROS" | "ANDAMIAJE";

/** Pieza de un equipo que se arma con el inventario. */
export interface ComponenteDeTipo {
  clave: string;
  nombre: string;
}

/** Catálogo de tipos de equipo: es de empresa, compartido entre sucursales. */
export interface TipoDeEquipo extends Entidad {
  clave: string;
  nombre: string;
  familia: FamiliaEquipo;
  /** Renta diaria: base del «riesgo diario» de lo detenido en taller. */
  tarifaDiaria?: number;
  /** Horas de uso entre servicios preventivos. */
  intervaloHoras?: number;
  /** Vacía si el equipo no se arma con piezas sueltas. */
  componentes: ComponenteDeTipo[];
}

export type TipoUbicacion = "ALMACEN" | "TALLER" | "CLIENTE" | "OBRA";

/**
 * Dónde está un activo. `id` apunta a una `Sede` si es taller o almacén, y a
 * un cliente o a un proyecto si es cliente u obra.
 */
export interface UbicacionActivo {
  tipo: TipoUbicacion;
  id?: string;
  nombre: string;
}

export type EstatusActivo =
  "OPERANDO" | "DISPONIBLE" | "EN_TALLER" | "POR_DIAGNOSTICAR" | "DIAGNOSTICADO";

/** Cambio de ubicación: guarda las dos completas, así se sabe en qué almacén estuvo. */
export interface MovimientoActivo {
  fecha: FechaISO;
  de: UbicacionActivo;
  a: UbicacionActivo;
  motivo: string;
}

/** Unidad con número de serie e historia; si trae `componenteClave`, es una pieza de un equipo armable. */
export interface Activo extends EntidadDeSucursal {
  serie: string;
  tipoClave: string;
  componenteClave?: string;
  descripcion: string;
  fechaCompra: FechaISO;
  fechaFabricacion?: FechaISO;
  proveedorId?: string;
  garantiaHasta?: FechaISO;
  certificacionHasta?: FechaISO;
  horasDeUso?: number;
  zona: string;
  ubicacion: UbicacionActivo;
  estatus: EstatusActivo;
  movimientos: MovimientoActivo[];
}

export type TipoSede = "TALLER" | "ALMACEN";

/** Taller o almacén de la sucursal; su `contacto` recibe los avisos de recall. */
export interface Sede extends EntidadDeSucursal {
  nombre: string;
  tipo: TipoSede;
  zona: string;
  especialidad?: string;
  responsable: string;
  /** Teléfono de WhatsApp. */
  contacto: string;
}

/** Estancia de un activo en un taller: abierta mientras no tenga `fechaSalida`. */
export interface IngresoATaller extends EntidadDeSucursal {
  activoId: string;
  /** Una sede de tipo `TALLER`. */
  sedeId: string;
  fechaEntrada: FechaISO;
  motivo: string;
  diagnostico?: string;
  fechaDiagnostico?: FechaISO;
  fechaSalida?: FechaISO;
  ordenId?: string;
}

export type TipoCentro = "OBRA" | "INMUEBLE" | "TALLER" | "GENERAL";

/** A qué se carga el gasto de mantenimiento; cada centro tiene su presupuesto anual. */
export interface CentroDeMantenimiento extends EntidadDeSucursal {
  nombre: string;
  tipo: TipoCentro;
  proyectoId?: string;
  /** El registro de otro módulo (o la sede, en un centro `TALLER`). */
  referencia?: { modulo: IdModulo; id: string };
}

export interface PresupuestoDeMantenimiento extends EntidadDeSucursal {
  centroId: string;
  anio: number;
  monto: number;
}

export type CategoriaMantenimiento =
  | "MECANICA"
  | "ELECTRICA"
  | "HIDRAULICA"
  | "PINTURA"
  | "IMPERMEABILIZACION"
  | "PLOMERIA"
  | "CLIMA"
  | "LIMPIEZA";

/** Actividad preventiva que cada año solo necesita los meses y el recurso. */
export interface PlanPreventivo extends EntidadDeSucursal {
  centroId: string;
  activoId?: string;
  titulo: string;
  categoria: CategoriaMantenimiento;
  /** Meses del año (1 a 12) en que toca. */
  meses: number[];
  proveedorId?: string;
  sedeId?: string;
  costoEstimado: number;
  activo: boolean;
}

export type TipoOrden = "PREVENTIVO" | "CORRECTIVO" | "INSPECCION";

export type EstatusOrden = "PROGRAMADA" | "EN_PROCESO" | "FINALIZADA" | "CANCELADA";

/** El estatus guardado más `VENCIDA`, que se deriva: programada con fecha anterior a hoy. */
export type EstadoVisibleOrden = EstatusOrden | "VENCIDA";

export interface OrdenDeMantenimiento extends EntidadDeSucursal {
  /** `OM-AAAA-NNNN`. */
  folio: string;
  centroId: string;
  activoId?: string;
  /** Texto libre, para los equipos sin serie. */
  equipo: string;
  titulo: string;
  descripcion: string;
  tipo: TipoOrden;
  horasObjetivo?: number;
  categoria: CategoriaMantenimiento;
  estatus: EstatusOrden;
  proveedorId?: string;
  sedeId?: string;
  fechaProgramada: FechaISO;
  fechaInicio?: FechaISO;
  fechaFin?: FechaISO;
  costoEstimado: number;
  costoReal?: number;
  evidenciaAntes: ArchivoAdjunto[];
  evidenciaDespues: ArchivoAdjunto[];
  facturaSatId?: string;
  planId?: string;
}

/** Aviso de un recall a una sede: el mensaje simulado que se le mandó. */
export interface AvisoRecall {
  sedeId: string;
  mensajeId: string;
}

export interface Recall extends EntidadDeSucursal {
  titulo: string;
  proveedorId?: string;
  compraDesde?: FechaISO;
  compraHasta?: FechaISO;
  prefijoSerie?: string;
  activoIds: string[];
  avisos: AvisoRecall[];
}

/** Valor de un filtro de pantalla sin elegir: no filtra (uno solo para todo el módulo). */
export const TODOS = "__todos__";
export type Todos = typeof TODOS;
