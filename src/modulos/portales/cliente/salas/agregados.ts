import {
  esSala,
  franjasLibres,
  textoDeFranjas,
  type Espacio,
  type FranjaLibre,
  type ReservaDeSala,
  type SedeDeEspacios,
} from "@/modulos/espacios";
import type { FechaISO } from "@/nucleo/tipos";

import type { SalaReservable } from "../dominio/tipos";

/*
 * «Reservar sala» del portal (decisiones 5 y 14 del sub-plan 12b): las salas
 * publicadas y reservables en la app de las sedes donde el cliente tiene su
 * oficina, sus huecos del día elegido y las reservas propias por fecha.
 */

/**
 * Las salas que el cliente puede reservar, con la ocupación de todos desde hoy
 * y sin la identidad de quién reservó.
 */
export function salasReservables(
  espacios: readonly Espacio[],
  sedes: readonly SedeDeEspacios[],
  reservas: readonly ReservaDeSala[],
  sedesDelCliente: ReadonlySet<string>,
  hoy: FechaISO,
): SalaReservable[] {
  const nombreDeSede = new Map(sedes.map((sede) => [sede.id, sede.nombre]));
  return espacios
    .filter(
      (espacio) =>
        esSala(espacio.tipo) &&
        espacio.estado === "PUBLICADO" &&
        espacio.publicacion.reservableEnApp &&
        sedesDelCliente.has(espacio.sedeId),
    )
    .map((sala) => ({
      sala,
      sedeNombre: nombreDeSede.get(sala.sedeId) ?? sala.sedeId,
      ocupacion: reservas
        .filter((reserva) => reserva.espacioId === sala.id && reserva.fecha >= hoy)
        .map(({ espacioId, fecha, horaInicio, horaFin, estado }) => ({
          espacioId,
          fecha,
          horaInicio,
          horaFin,
          estado,
        })),
    }));
}

export interface SalaDelDia extends SalaReservable {
  huecos: FranjaLibre[];
  texto: string;
}

/** Cada sala con sus huecos libres del día elegido. */
export function salasDelDia(
  salas: readonly SalaReservable[],
  fecha: FechaISO,
): SalaDelDia[] {
  return salas.map((sala) => {
    const huecos = franjasLibres(sala.ocupacion, sala.sala.id, fecha);
    return { ...sala, huecos, texto: textoDeFranjas(huecos) };
  });
}

/** Las reservas propias de hoy en adelante, sin las canceladas, agrupadas por fecha. */
export function reservasPorFecha(
  reservas: readonly ReservaDeSala[],
  hoy: FechaISO,
): { fecha: FechaISO; reservas: ReservaDeSala[] }[] {
  const grupos = new Map<FechaISO, ReservaDeSala[]>();
  const vigentes = reservas
    .filter((reserva) => reserva.fecha >= hoy && reserva.estado !== "CANCELADA")
    .toSorted((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio - b.horaInicio);
  for (const reserva of vigentes) {
    grupos.set(reserva.fecha, [...(grupos.get(reserva.fecha) ?? []), reserva]);
  }
  return [...grupos].map(([fecha, delDia]) => ({ fecha, reservas: delDia }));
}
