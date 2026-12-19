import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { motivoParaNoAgendar, motivoParaNoCancelar } from "../dominio/citas";
import type {
  CitaMedica,
  EntradaDeCita,
  HoraDelDia,
  TomaRegistrada,
} from "../dominio/tipos";
import { tomasDeHoy } from "../dominio/tratamiento";
import {
  repoCitas,
  repoIndicaciones,
  repoMedicos,
  repoPacientes,
  repoTomas,
} from "./repositorios";

/*
 * Lo que escribe la app de salud (decisiones 4 y 5 del sub-plan 20b): agendar
 * y cancelar una cita propia y registrar una toma propia. Rechazan lo que no es
 * del paciente con `ErrorDeNegocio`. No consultan permisos: los aplica la
 * pantalla. El reloj es el del contexto de datos.
 */

async function citaDelPaciente(pacienteId: string, citaId: string): Promise<CitaMedica> {
  const cita = (await repoCitas.listarTodas()).find((c) => c.id === citaId);
  if (!cita || cita.pacienteId !== pacienteId) {
    throw new ErrorDeNegocio("No se encontró la cita entre las tuyas.");
  }
  return cita;
}

/**
 * Agenda una cita del paciente con las reglas de `motivoParaNoAgendar`,
 * contando las citas de todos los pacientes del médico. La cita queda en la
 * sucursal del médico: el usuario del paciente puede tener otra.
 */
export async function agendarCita(
  pacienteId: string,
  entrada: EntradaDeCita,
): Promise<CitaMedica> {
  const [paciente, medicos, citas] = await Promise.all([
    repoPacientes.obtener(pacienteId),
    repoMedicos.listarTodas(),
    repoCitas.listarTodas(),
  ]);
  if (!paciente?.activo) {
    throw new ErrorDeNegocio("Tu ficha de paciente ya no está disponible.");
  }
  const medico = medicos.find((m) => m.id === entrada.medicoId);
  if (!medico) throw new ErrorDeNegocio("Elige un médico de la lista.");
  const motivo = motivoParaNoAgendar(
    entrada,
    medico,
    citas.filter((c) => c.medicoId === medico.id && c.estado === "PROGRAMADA"),
    citas.filter((c) => c.pacienteId === pacienteId),
    contextoDatos().ahora,
  );
  if (motivo) throw new ErrorDeNegocio(motivo);
  return conContextoDatos({ sucursalActivaId: medico.sucursalId }, () =>
    repoCitas.crear({
      sucursalId: medico.sucursalId,
      pacienteId,
      medicoId: medico.id,
      fecha: entrada.fecha,
      hora: entrada.hora,
      motivo: entrada.motivo.trim(),
      estado: "PROGRAMADA",
    }),
  );
}

/** Cancela una cita del paciente con 24 horas de anticipación o más. */
export async function cancelarCita(
  pacienteId: string,
  citaId: string,
): Promise<CitaMedica> {
  const cita = await citaDelPaciente(pacienteId, citaId);
  const motivo = motivoParaNoCancelar(cita, contextoDatos().ahora);
  if (motivo) throw new ErrorDeNegocio(motivo);
  return conContextoDatos({ sucursalActivaId: cita.sucursalId }, () =>
    repoCitas.actualizar(cita.id, { estado: "CANCELADA" }),
  );
}

/**
 * Registra la toma de uno de los horarios sugeridos de hoy de una indicación
 * vigente del paciente; el mismo horario no se registra dos veces.
 */
export async function registrarToma(
  pacienteId: string,
  indicacionId: string,
  hora: HoraDelDia,
): Promise<TomaRegistrada> {
  const indicacion = (await repoIndicaciones.listarTodas()).find(
    (i) => i.id === indicacionId && i.pacienteId === pacienteId,
  );
  if (!indicacion) {
    throw new ErrorDeNegocio("No se encontró la indicación entre las tuyas.");
  }
  const { hoy } = contextoDatos();
  const fila = tomasDeHoy([indicacion], await repoTomas.listarTodas(), hoy).find(
    (f) => f.hora === hora,
  );
  if (!fila) throw new ErrorDeNegocio("Ese horario no es una toma de hoy.");
  if (fila.registrada) throw new ErrorDeNegocio("Esa toma ya está registrada.");
  return repoTomas.crear({ indicacionId: indicacion.id, fecha: hoy, hora });
}
