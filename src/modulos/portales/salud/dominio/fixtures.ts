import type { CitaMedica, Indicacion, Medico, Paciente, TomaRegistrada } from "./tipos";

/*
 * Constructores de datos mínimos para las pruebas de la app de salud
 * (sub-plan 20b). El módulo no importa fixtures de otro módulo (C1.4).
 */

const MOMENTO = "2026-12-01T09:00:00-06:00";
const BASE = { creadoEn: MOMENTO, actualizadoEn: MOMENTO };

export const MEDICO = "med-1";
export const PACIENTE = "pac-1";
export const INDICACION = "ind-1";

export function unMedico(parcial: Partial<Medico> = {}): Medico {
  return {
    ...BASE,
    id: MEDICO,
    sucursalId: "suc-001",
    nombre: "Dra. Elena Garza",
    especialidad: "Medicina general",
    consultorio: "Consultorio 1",
    diasDeConsulta: [1, 2, 3, 4, 5],
    horaInicio: "09:00",
    horaFin: "11:00",
    duracionMinutos: 30,
    ...parcial,
  };
}

export function unPaciente(parcial: Partial<Paciente> = {}): Paciente {
  return {
    ...BASE,
    id: PACIENTE,
    nombre: "Andrea Treviño Salinas",
    telefono: "+52 81 5555 0101",
    medicoDeCabeceraId: MEDICO,
    activo: true,
    ...parcial,
  };
}

export function unaCita(parcial: Partial<CitaMedica> = {}): CitaMedica {
  return {
    ...BASE,
    id: "cit-1",
    sucursalId: "suc-001",
    pacienteId: PACIENTE,
    medicoId: MEDICO,
    fecha: "2026-12-08",
    hora: "09:00",
    motivo: "Revisión general",
    estado: "PROGRAMADA",
    ...parcial,
  };
}

export function unaIndicacion(parcial: Partial<Indicacion> = {}): Indicacion {
  return {
    ...BASE,
    id: INDICACION,
    pacienteId: PACIENTE,
    medicamento: "Vitamina D",
    dosis: "1 cápsula",
    cadaHoras: 8,
    desde: "2026-11-01",
    hasta: "2027-01-31",
    ...parcial,
  };
}

export function unaToma(parcial: Partial<TomaRegistrada> = {}): TomaRegistrada {
  return {
    ...BASE,
    id: "tom-1",
    indicacionId: INDICACION,
    fecha: "2026-12-06",
    hora: "08:00",
    ...parcial,
  };
}
