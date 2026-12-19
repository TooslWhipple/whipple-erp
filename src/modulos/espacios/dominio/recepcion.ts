import { formatCantidad } from "@/nucleo/formato";
import type { MomentoISO } from "@/nucleo/tipos";

import { MINUTOS_POR_HORA, momentoLocal, reservaTermino, textoDeHora } from "./salas";
import type { ReservaDeSala, VisitaDeRecepcion } from "./tipos";

/*
 * Recepción y check-in (decisión 9 del sub-plan 12b; sin captura, diseño
 * propio, por validar con Allan): el check-in de una reserva se hace en su
 * horario o con hasta 15 minutos de anticipación, y el check-out solo de una
 * reserva en curso.
 */

export const MINUTOS_DE_TOLERANCIA = 15;

const MS_POR_MINUTO = 60_000;

/**
 * Por qué no se puede hacer el check-in, o `null` si se puede: la reserva
 * está reservada, es de hoy y estamos entre 15 minutos antes de su inicio y su
 * fin.
 */
export function puedeHacerCheckIn(
  reserva: Pick<ReservaDeSala, "estado" | "fecha" | "horaInicio" | "horaFin">,
  ahora: MomentoISO,
): string | null {
  if (reserva.estado !== "RESERVADA") {
    return "Solo una reserva pendiente admite check-in.";
  }
  if (reservaTermino(reserva, ahora)) return "La reserva ya terminó.";
  const { fecha, minutos } = momentoLocal(ahora);
  const abre = reserva.horaInicio * MINUTOS_POR_HORA - MINUTOS_DE_TOLERANCIA;
  if (reserva.fecha > fecha || minutos < abre) {
    return `El check-in abre ${formatCantidad(MINUTOS_DE_TOLERANCIA, "minuto", "minutos")} antes de las ${textoDeHora(reserva.horaInicio)}.`;
  }
  return null;
}

/** Por qué no se puede hacer el check-out, o `null` si se puede: solo en curso. */
export function puedeHacerCheckOut(
  reserva: Pick<ReservaDeSala, "estado">,
): string | null {
  return reserva.estado === "EN_CURSO"
    ? null
    : "Solo una reserva en curso admite check-out.";
}

/** Los visitantes que siguen dentro: sin salida registrada, del más reciente al más antiguo. */
export function visitasAbiertas(
  visitas: readonly VisitaDeRecepcion[],
): VisitaDeRecepcion[] {
  return visitas
    .filter((visita) => visita.salidaEl === undefined)
    .toSorted((a, b) => b.llegadaEl.localeCompare(a.llegadaEl));
}

function textoDeDuracion(minutos: number): string {
  const horas = Math.floor(minutos / MINUTOS_POR_HORA);
  const resto = minutos % MINUTOS_POR_HORA;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/**
 * La estancia de una visita: «Dentro desde 10:15 · 1 h 20 min» o
 * «10:15–11:40 · 1 h 25 min».
 */
export function textoDeEstancia(visita: VisitaDeRecepcion, ahora: MomentoISO): string {
  const fin = visita.salidaEl ?? ahora;
  const minutos = Math.max(
    0,
    Math.floor((Date.parse(fin) - Date.parse(visita.llegadaEl)) / MS_POR_MINUTO),
  );
  const llegada = visita.llegadaEl.slice(11, 16);
  const rango = visita.salidaEl
    ? `${llegada}–${visita.salidaEl.slice(11, 16)}`
    : `Dentro desde ${llegada}`;
  return `${rango} · ${textoDeDuracion(minutos)}`;
}
