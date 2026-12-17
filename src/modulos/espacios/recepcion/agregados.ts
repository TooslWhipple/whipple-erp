import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { visitasAbiertas } from "../dominio/recepcion";
import { ocupaLaSala, reservaTermino } from "../dominio/salas";
import type { Espacio, ReservaDeSala, VisitaDeRecepcion } from "../dominio/tipos";

/*
 * Lo que muestra la recepción de una sede (decisión 9 del sub-plan 12b): los
 * visitantes de hoy y los que siguen dentro, y las reservas de sala del día.
 */

export interface IndicadoresDeRecepcion {
  dentro: number;
  visitasDeHoy: number;
  reservasDeHoy: number;
  checkInsPendientes: number;
}

/**
 * Las visitas de la sede que llegaron hoy y las que siguen dentro desde otro
 * día: primero las abiertas y luego las cerradas, de la más reciente a la más
 * antigua.
 */
export function visitasDeLaSede(
  visitas: readonly VisitaDeRecepcion[],
  sedeId: string,
  hoy: FechaISO,
): VisitaDeRecepcion[] {
  const deLaSede = visitas.filter((visita) => visita.sedeId === sedeId);
  const abiertas = visitasAbiertas(deLaSede);
  const cerradasDeHoy = deLaSede
    .filter((visita) => visita.salidaEl !== undefined && visita.llegadaEl.startsWith(hoy))
    .toSorted((a, b) => b.llegadaEl.localeCompare(a.llegadaEl));
  return [...abiertas, ...cerradasDeHoy];
}

/** Las reservas activas de hoy en las salas de la sede, por hora de inicio. */
export function reservasDelDia(
  reservas: readonly ReservaDeSala[],
  salas: readonly Pick<Espacio, "id" | "sedeId">[],
  sedeId: string,
  hoy: FechaISO,
): ReservaDeSala[] {
  const deLaSede = new Set(salas.filter((s) => s.sedeId === sedeId).map((s) => s.id));
  return reservas
    .filter(
      (reserva) =>
        deLaSede.has(reserva.espacioId) && reserva.fecha === hoy && ocupaLaSala(reserva),
    )
    .toSorted(
      (a, b) => a.horaInicio - b.horaInicio || a.espacioId.localeCompare(b.espacioId),
    );
}

/** Los indicadores del día de la sede, sobre lo que ya recortaron las funciones de arriba. */
export function indicadoresDeRecepcion(
  visitas: readonly VisitaDeRecepcion[],
  reservasDeHoy: readonly ReservaDeSala[],
  hoy: FechaISO,
  ahora: MomentoISO,
): IndicadoresDeRecepcion {
  return {
    dentro: visitasAbiertas(visitas).length,
    visitasDeHoy: visitas.filter((visita) => visita.llegadaEl.startsWith(hoy)).length,
    reservasDeHoy: reservasDeHoy.length,
    checkInsPendientes: reservasDeHoy.filter(
      (reserva) => reserva.estado === "RESERVADA" && !reservaTermino(reserva, ahora),
    ).length,
  };
}
