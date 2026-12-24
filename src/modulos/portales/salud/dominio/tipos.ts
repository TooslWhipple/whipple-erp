import type { HoraDelDia } from "@/modulos/logistica";
import type { Entidad, EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/*
 * Modelo de la app de salud (sub-plan 20b del catálogo 88; diseño propio, por
 * validar con Allan). Sin diagnósticos ni datos clínicos: solo citas y
 * tratamiento de demostración.
 */

export type { HoraDelDia };

/** Día de la semana: 1 = lunes … 7 = domingo. */
export type DiaDeLaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Medico extends EntidadDeSucursal {
  nombre: string;
  especialidad: string;
  consultorio: string;
  diasDeConsulta: DiaDeLaSemana[];
  horaInicio: HoraDelDia;
  horaFin: HoraDelDia;
  /** Minutos que dura cada cita. */
  duracionMinutos: number;
}

export interface Paciente extends Entidad {
  nombre: string;
  /** Sin teléfono no sale el recordatorio por WhatsApp. */
  telefono?: string;
  medicoDeCabeceraId: string;
  activo: boolean;
}

export type EstadoDeCita = "PROGRAMADA" | "CANCELADA" | "ATENDIDA";

/** La cita es de la sucursal del médico. */
export interface CitaMedica extends EntidadDeSucursal {
  pacienteId: string;
  medicoId: string;
  fecha: FechaISO;
  hora: HoraDelDia;
  motivo: string;
  estado: EstadoDeCita;
  recordatorioEnviado?: boolean;
}

export type CadaHoras = 6 | 8 | 12 | 24;

export interface Indicacion extends Entidad {
  pacienteId: string;
  medicamento: string;
  dosis: string;
  cadaHoras: CadaHoras;
  desde: FechaISO;
  hasta: FechaISO;
  nota?: string;
}

/** `hora` es el horario sugerido que cubre la toma, no la hora del reloj. */
export interface TomaRegistrada extends Entidad {
  indicacionId: string;
  fecha: FechaISO;
  hora: HoraDelDia;
}

/** Un horario ocupado de un médico, sin datos del paciente que lo ocupa. */
export interface OcupadoDeMedico {
  medicoId: string;
  fecha: FechaISO;
  hora: HoraDelDia;
}

/** Lo que captura el paciente al agendar. */
export interface EntradaDeCita {
  medicoId: string;
  fecha: FechaISO;
  hora: HoraDelDia;
  motivo: string;
}

/** Una toma esperada hoy: su horario sugerido y si ya se registró. */
export interface TomaDelDia {
  indicacion: Indicacion;
  hora: HoraDelDia;
  registrada: boolean;
}

/** Lo que lee la app de un paciente. */
export interface DatosDeSalud {
  paciente: Paciente;
  medicos: Medico[];
  citas: CitaMedica[];
  indicaciones: Indicacion[];
  tomas: TomaRegistrada[];
  ocupados: OcupadoDeMedico[];
}

export interface EstadoDeLaAppDeSalud {
  /** La sesión ya cargó y no tiene paciente: ni ligado ni por supervisar el portal. */
  sinPaciente: boolean;
  datos?: DatosDeSalud;
  cargando: boolean;
  error: Error | null;
  hoy: FechaISO;
}
