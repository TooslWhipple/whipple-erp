import type { Entidad, EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Tipos del módulo de personal (Contrato del sub-plan 16b). Un empleado no es
 * un `Usuario`: puede no entrar al sistema, y quien entra puede no ser
 * empleado (el contratista, el proveedor y la arrendataria no lo son).
 */

export interface Empleado extends EntidadDeSucursal {
  /** Consecutivo de cuatro dígitos: "0001". */
  numero: string;
  nombre: string;
  puesto: string;
  departamento: string;
  zona: string;
  sueldoMensual: number;
  ingreso: FechaISO;
  activo: boolean;
  /** Liga opcional con la sesión; no es `Usuario`. */
  usuarioId?: string;
}

export interface Curso extends Entidad {
  clave: string;
  nombre: string;
  obligatorio: boolean;
  /** Con valor, el curso es una certificación que vence. */
  vigenciaMeses?: number;
  activo: boolean;
}

export type ResultadoDeParticipacion = "CUMPLIDA" | "NO_CUMPLIDA";

export type CausaDeIncumplimiento =
  "REPROGRAMACION" | "CARGA_DE_TRABAJO" | "INCAPACIDAD_O_PERMISO" | "SIN_AVISO" | "OTRA";

export interface Participacion extends EntidadDeSucursal {
  empleadoId: string;
  cursoId: string;
  programadaPara: FechaISO;
  resultado?: ResultadoDeParticipacion;
  causa?: CausaDeIncumplimiento;
  registradaEn?: MomentoISO;
}

export interface ParametrosDePersonal extends Entidad {
  /** Fracción: 0.32 es 32 %. */
  cargasSociales: number;
}

/** Lo que se captura de un empleado; el número y el estado los pone el servicio. */
export type DatosDeEmpleado = Pick<
  Empleado,
  | "nombre"
  | "puesto"
  | "departamento"
  | "zona"
  | "sueldoMensual"
  | "ingreso"
  | "usuarioId"
>;

/** Lo que se captura de un curso. */
export type DatosDeCurso = Pick<
  Curso,
  "clave" | "nombre" | "obligatorio" | "vigenciaMeses" | "activo"
>;
