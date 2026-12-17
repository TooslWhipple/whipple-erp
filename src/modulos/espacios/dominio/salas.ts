import { horaDe, minutosDe } from "@/modulos/logistica";
import type { TonoChip } from "@/components/shared";
import { sumarDias } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { EstadoDeReserva, OcupacionDeSala } from "./tipos";

/*
 * Salas por franja horaria (decisión 5 del sub-plan 12b; diseño propio, por
 * validar con Allan): horas enteras de 8 a 20, rangos contiguos sin traslape
 * y de 4 horas como máximo. Todo se compara en la hora local del reloj de
 * `ahora`, la misma en que se capturan las reservas.
 */

export const HORA_DE_APERTURA = 8;
export const HORA_DE_CIERRE = 20;
export const HORAS_MAXIMAS_POR_RESERVA = 4;

export const ETIQUETA_ESTADO_DE_RESERVA: Record<EstadoDeReserva, string> = {
  RESERVADA: "Reservada",
  EN_CURSO: "En curso",
  COMPLETADA: "Completada",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_DE_RESERVA: Record<EstadoDeReserva, TonoChip> = {
  RESERVADA: "azul",
  EN_CURSO: "verde",
  COMPLETADA: "neutro",
  CANCELADA: "rojo",
};

/** Días que se ofrecen para reservar: hoy y los seis siguientes. */
const DIAS_PARA_RESERVAR = 7;

export const MINUTOS_POR_HORA = 60;

export interface FranjaLibre {
  desde: number;
  hasta: number;
}

/** El día y el minuto del día de un momento, en su hora local. */
export function momentoLocal(ahora: MomentoISO): { fecha: FechaISO; minutos: number } {
  return { fecha: ahora.slice(0, 10), minutos: minutosDe(ahora.slice(11, 16)) };
}

/** "10:00" de una hora entera. */
export function textoDeHora(hora: number): string {
  return horaDe(hora * MINUTOS_POR_HORA);
}

/** Las horas en que puede empezar una reserva: de la apertura a una antes del cierre. */
export const HORAS_DE_INICIO: readonly number[] = Array.from(
  { length: HORA_DE_CIERRE - HORA_DE_APERTURA },
  (_, i) => HORA_DE_APERTURA + i,
);

/** Las horas en que puede terminar una reserva: de una después de la apertura al cierre. */
export const HORAS_DE_FIN: readonly number[] = HORAS_DE_INICIO.map((hora) => hora + 1);

/** Los días que se ofrecen para reservar a partir de `hoy`. */
export function diasParaReservar(hoy: FechaISO): FechaISO[] {
  return Array.from({ length: DIAS_PARA_RESERVAR }, (_, i) => sumarDias(hoy, i));
}

/** Una reserva cancelada ya no ocupa la sala. */
export function ocupaLaSala(reserva: Pick<OcupacionDeSala, "estado">): boolean {
  return reserva.estado !== "CANCELADA";
}

function ocupacionDelDia(
  reservas: readonly OcupacionDeSala[],
  salaId: string,
  fecha: FechaISO,
): OcupacionDeSala[] {
  return reservas
    .filter(
      (reserva) =>
        reserva.espacioId === salaId && reserva.fecha === fecha && ocupaLaSala(reserva),
    )
    .toSorted((a, b) => a.horaInicio - b.horaInicio);
}

/**
 * Los huecos libres del día entre la apertura y el cierre, unidos: dos
 * reservas seguidas dejan un solo hueco antes y otro después. Sin reservas,
 * un solo hueco de todo el día. Las canceladas no ocupan.
 */
export function franjasLibres(
  reservas: readonly OcupacionDeSala[],
  salaId: string,
  fecha: FechaISO,
): FranjaLibre[] {
  const huecos: FranjaLibre[] = [];
  let desde = HORA_DE_APERTURA;
  for (const reserva of ocupacionDelDia(reservas, salaId, fecha)) {
    if (reserva.horaInicio > desde) huecos.push({ desde, hasta: reserva.horaInicio });
    desde = Math.max(desde, reserva.horaFin);
  }
  if (desde < HORA_DE_CIERRE) huecos.push({ desde, hasta: HORA_DE_CIERRE });
  return huecos;
}

/** «Libre todo el día», «Libre 10:00–13:00 y 15:00–20:00» o «Ocupada todo el día». */
export function textoDeFranjas(huecos: readonly FranjaLibre[]): string {
  if (huecos.length === 0) return "Ocupada todo el día";
  const [primero] = huecos;
  if (
    huecos.length === 1 &&
    primero.desde === HORA_DE_APERTURA &&
    primero.hasta === HORA_DE_CIERRE
  ) {
    return "Libre todo el día";
  }
  const rangos = huecos.map(
    (hueco) => `${textoDeHora(hueco.desde)}–${textoDeHora(hueco.hasta)}`,
  );
  const ultimo = rangos.pop();
  return `Libre ${rangos.length > 0 ? `${rangos.join(", ")} y ${ultimo}` : ultimo}`;
}

/** Si la reserva ya empezó: es de un día pasado o su hora de inicio ya llegó. */
export function reservaEmpezo(
  reserva: Pick<OcupacionDeSala, "fecha" | "horaInicio">,
  ahora: MomentoISO,
): boolean {
  const { fecha, minutos } = momentoLocal(ahora);
  return (
    reserva.fecha < fecha ||
    (reserva.fecha === fecha && reserva.horaInicio * MINUTOS_POR_HORA <= minutos)
  );
}

/** Si la hora de fin de la reserva ya pasó. */
export function reservaTermino(
  reserva: Pick<OcupacionDeSala, "fecha" | "horaFin">,
  ahora: MomentoISO,
): boolean {
  const { fecha, minutos } = momentoLocal(ahora);
  return (
    reserva.fecha < fecha ||
    (reserva.fecha === fecha && reserva.horaFin * MINUTOS_POR_HORA <= minutos)
  );
}

/** Si la sala está ocupada en el minuto de `ahora`. */
export function salaOcupadaAhora(
  reservas: readonly OcupacionDeSala[],
  salaId: string,
  ahora: MomentoISO,
): boolean {
  return ocupacionDelDia(reservas, salaId, momentoLocal(ahora).fecha).some(
    (reserva) => reservaEmpezo(reserva, ahora) && !reservaTermino(reserva, ahora),
  );
}

/**
 * Por qué no cabe la reserva, o `null` si cabe: horas enteras con el fin
 * después del inicio, dentro del horario, de 4 horas o menos, sin traslape con
 * otra reserva activa de la sala y sin empezar en una franja que ya terminó (la
 * franja en curso sí se puede reservar).
 */
export function puedeReservar(
  reservas: readonly OcupacionDeSala[],
  salaId: string,
  fecha: FechaISO,
  horaInicio: number,
  horaFin: number,
  ahora: MomentoISO,
): string | null {
  if (!Number.isInteger(horaInicio) || !Number.isInteger(horaFin)) {
    return "Las salas se reservan por horas completas.";
  }
  if (horaFin <= horaInicio) {
    return "La hora de fin debe ser posterior a la de inicio.";
  }
  if (horaInicio < HORA_DE_APERTURA || horaFin > HORA_DE_CIERRE) {
    return `Las salas se reservan de ${textoDeHora(HORA_DE_APERTURA)} a ${textoDeHora(HORA_DE_CIERRE)}.`;
  }
  if (horaFin - horaInicio > HORAS_MAXIMAS_POR_RESERVA) {
    return `Una reserva dura como máximo ${formatCantidad(HORAS_MAXIMAS_POR_RESERVA, "hora", "horas")}.`;
  }
  // La primera franja del rango ya terminó; la que está en curso sí se reserva.
  if (reservaTermino({ fecha, horaFin: horaInicio + 1 }, ahora)) {
    return "Esa franja ya pasó.";
  }
  const choque = ocupacionDelDia(reservas, salaId, fecha).find(
    (reserva) => reserva.horaInicio < horaFin && horaInicio < reserva.horaFin,
  );
  if (choque) {
    return `La sala ya está reservada de ${textoDeHora(choque.horaInicio)} a ${textoDeHora(choque.horaFin)}.`;
  }
  return null;
}
