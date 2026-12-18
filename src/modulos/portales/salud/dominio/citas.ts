import type { TonoChip } from "@/components/shared";
import { momentoLocal } from "@/modulos/espacios";
import { horaDe, minutosDe } from "@/modulos/logistica";
import { diaDeLaSemana } from "@/modulos/tablero";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import type {
  CitaMedica,
  EntradaDeCita,
  EstadoDeCita,
  HoraDelDia,
  Medico,
  OcupadoDeMedico,
  Paciente,
} from "./tipos";

/*
 * Reglas de las citas de la app de salud (decisión 4 del sub-plan 20b): los
 * horarios salen de la jornada del médico, cada `duracionMinutos`, en sus días
 * de consulta; se agenda con hasta 30 días y se cancela con 24 horas.
 */

export const DIAS_MAXIMOS_PARA_AGENDAR = 30;
export const HORAS_MINIMAS_PARA_CANCELAR = 24;

const MINUTOS_POR_DIA = 24 * 60;

/** Lo que el paciente ve de una cita: su estado, o «por confirmar» si ya pasó sin cerrarse. */
export type EstadoVisibleDeCita = EstadoDeCita | "POR_CONFIRMAR";

export const ETIQUETA_ESTADO_CITA: Record<EstadoVisibleDeCita, string> = {
  PROGRAMADA: "Programada",
  CANCELADA: "Cancelada",
  ATENDIDA: "Atendida",
  POR_CONFIRMAR: "Por confirmar asistencia",
};

export const TONO_ESTADO_CITA: Record<EstadoVisibleDeCita, TonoChip> = {
  PROGRAMADA: "azul",
  CANCELADA: "rojo",
  ATENDIDA: "verde",
  POR_CONFIRMAR: "ambar",
};

/** Si el inicio de una cita (o de un horario) ya pasó en el reloj de `ahora`. */
function yaEmpezo(fecha: FechaISO, hora: HoraDelDia, ahora: MomentoISO): boolean {
  const actual = momentoLocal(ahora);
  return (
    fecha < actual.fecha || (fecha === actual.fecha && minutosDe(hora) <= actual.minutos)
  );
}

/** Los horarios de la jornada del médico en una fecha: vacíos si no consulta ese día. */
export function horariosDeJornada(medico: Medico, fecha: FechaISO): HoraDelDia[] {
  if (!medico.diasDeConsulta.some((dia) => dia === diaDeLaSemana(fecha))) return [];
  const horarios: HoraDelDia[] = [];
  const fin = minutosDe(medico.horaFin);
  for (
    let minutos = minutosDe(medico.horaInicio);
    minutos + medico.duracionMinutos <= fin;
    minutos += medico.duracionMinutos
  ) {
    horarios.push(horaDe(minutos));
  }
  return horarios;
}

/**
 * Los horarios libres de un médico en una fecha: los de su jornada, en sus
 * días de consulta, sin los ocupados por una cita programada de cualquier
 * paciente y sin los que ya pasaron.
 */
export function horariosDisponibles(
  medico: Medico,
  ocupados: readonly OcupadoDeMedico[],
  fecha: FechaISO,
  ahora: MomentoISO,
): HoraDelDia[] {
  return horariosDeJornada(medico, fecha).filter(
    (hora) =>
      !yaEmpezo(fecha, hora, ahora) &&
      !ocupados.some(
        (o) => o.medicoId === medico.id && o.fecha === fecha && o.hora === hora,
      ),
  );
}

/**
 * Por qué no se puede agendar la cita, o `undefined` si cabe: hasta 30 días de
 * anticipación, un horario disponible del médico y sin otra cita programada del
 * paciente a esa hora ni con ese médico ese día.
 */
export function motivoParaNoAgendar(
  entrada: EntradaDeCita,
  medico: Medico,
  ocupados: readonly OcupadoDeMedico[],
  citasDelPaciente: readonly CitaMedica[],
  ahora: MomentoISO,
): string | undefined {
  const hoy = momentoLocal(ahora).fecha;
  if (entrada.fecha > sumarDias(hoy, DIAS_MAXIMOS_PARA_AGENDAR)) {
    return `Solo puedes agendar con hasta ${formatCantidad(DIAS_MAXIMOS_PARA_AGENDAR, "día", "días")} de anticipación.`;
  }
  if (
    !horariosDisponibles(medico, ocupados, entrada.fecha, ahora).includes(entrada.hora)
  ) {
    return "Ese horario ya no está disponible: elige otro.";
  }
  const programadas = citasDelPaciente.filter((c) => c.estado === "PROGRAMADA");
  if (programadas.some((c) => c.fecha === entrada.fecha && c.hora === entrada.hora)) {
    return "Ya tienes una cita a esa hora.";
  }
  if (programadas.some((c) => c.fecha === entrada.fecha && c.medicoId === medico.id)) {
    return "Ya tienes una cita con este médico ese día.";
  }
  return undefined;
}

/** Por qué no se puede cancelar la cita, o `undefined`: debe estar programada y a 24 horas o más. */
export function motivoParaNoCancelar(
  cita: Pick<CitaMedica, "estado" | "fecha" | "hora">,
  ahora: MomentoISO,
): string | undefined {
  if (cita.estado !== "PROGRAMADA") return "Solo se cancelan las citas programadas.";
  const actual = momentoLocal(ahora);
  const faltan =
    diasEntre(actual.fecha, cita.fecha) * MINUTOS_POR_DIA +
    minutosDe(cita.hora) -
    actual.minutos;
  if (faltan < HORAS_MINIMAS_PARA_CANCELAR * 60) {
    const horas = formatCantidad(HORAS_MINIMAS_PARA_CANCELAR, "hora", "horas");
    return `Solo se cancela con ${horas} de anticipación: la cita es en menos de ${horas}.`;
  }
  return undefined;
}

/** Una cita programada que ya pasó se muestra «por confirmar asistencia»; no se cambia sola. */
export function estadoVisibleDeCita(
  cita: Pick<CitaMedica, "estado" | "fecha" | "hora">,
  ahora: MomentoISO,
): EstadoVisibleDeCita {
  return cita.estado === "PROGRAMADA" && yaEmpezo(cita.fecha, cita.hora, ahora)
    ? "POR_CONFIRMAR"
    : cita.estado;
}

/** La siguiente cita programada que aún no empieza, o `undefined`. */
export function proximaCita(
  citas: readonly CitaMedica[],
  ahora: MomentoISO,
): CitaMedica | undefined {
  return citas
    .filter((c) => c.estado === "PROGRAMADA" && !yaEmpezo(c.fecha, c.hora, ahora))
    .toSorted(
      (a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora),
    )[0];
}

/**
 * El aviso de la cita: con el recordatorio ya enviado lo dice; si aún saldrá
 * (la cita es de pasado mañana en adelante) lo promete; en otro caso, o sin
 * teléfono, no dice nada.
 */
export function avisoDeCita(
  cita: Pick<CitaMedica, "fecha" | "recordatorioEnviado">,
  paciente: Pick<Paciente, "telefono">,
  hoy: FechaISO,
): string | undefined {
  if (!paciente.telefono?.trim()) return undefined;
  if (cita.recordatorioEnviado) return "Ya te enviamos el recordatorio por WhatsApp";
  return diasEntre(hoy, cita.fecha) >= 2
    ? "Te avisaremos por WhatsApp un día antes"
    : undefined;
}
