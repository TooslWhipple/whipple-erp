import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { clientesConOficinaEnSede, esSala } from "../dominio/oficinas";
import { puedeHacerCheckIn, puedeHacerCheckOut } from "../dominio/recepcion";
import { puedeReservar, reservaEmpezo } from "../dominio/salas";
import type { ReservaDeSala, VisitaDeRecepcion } from "../dominio/tipos";
import {
  repoContratosDeOficina,
  repoEspacios,
  repoReservasDeSala,
  repoSedesDeEspacios,
  repoVisitas,
} from "./repositorios";

/*
 * Reservas de sala y recepción (decisiones 5, 9 y 14 del sub-plan 12b). Cada
 * escritura corre con la sucursal del propio registro (la de la sala o la de
 * la sede): quien reserva desde el portal o quien opera la recepción puede
 * tener otra sucursal activa.
 */

export interface EntradaDeReserva {
  espacioId: string;
  clienteId: string;
  fecha: FechaISO;
  horaInicio: number;
  horaFin: number;
}

export type EntradaDeVisita = Pick<
  VisitaDeRecepcion,
  "sedeId" | "nombre" | "empresa" | "anfitrion" | "motivo" | "gafete"
>;

function enSucursalDe<T>(sucursalId: string, fn: () => Promise<T>): Promise<T> {
  return conContextoDatos({ sucursalActivaId: sucursalId }, fn);
}

async function reservaDe(reservaId: string): Promise<ReservaDeSala> {
  const reserva = (await repoReservasDeSala.listarTodas()).find(
    (r) => r.id === reservaId,
  );
  if (!reserva) throw new ErrorDeNegocio("No se encontró la reserva.");
  return reserva;
}

/**
 * Reserva una sala publicada para un cliente con contrato de oficina vigente
 * en la sede de la sala, si la franja cabe (`puedeReservar`).
 */
export async function reservarSala(entrada: EntradaDeReserva): Promise<ReservaDeSala> {
  const sala = (await repoEspacios.listarTodas()).find((e) => e.id === entrada.espacioId);
  if (!sala || !esSala(sala.tipo) || sala.estado !== "PUBLICADO") {
    throw new ErrorDeNegocio("No se encontró la sala.");
  }
  const { hoy, ahora } = contextoDatos();
  const titulares = clientesConOficinaEnSede(
    await repoContratosDeOficina.listarTodas(),
    await repoEspacios.listarTodas(),
    sala.sedeId,
    hoy,
  );
  if (!titulares.has(entrada.clienteId)) {
    throw new ErrorDeNegocio(
      "Solo reservan la sala los clientes con contrato de oficina vigente en su sede.",
    );
  }
  const motivo = puedeReservar(
    await repoReservasDeSala.listarTodas(),
    sala.id,
    entrada.fecha,
    entrada.horaInicio,
    entrada.horaFin,
    ahora,
  );
  if (motivo) throw new ErrorDeNegocio(motivo);
  return enSucursalDe(sala.sucursalId, () =>
    repoReservasDeSala.crear({
      sucursalId: sala.sucursalId,
      espacioId: sala.id,
      clienteId: entrada.clienteId,
      fecha: entrada.fecha,
      horaInicio: entrada.horaInicio,
      horaFin: entrada.horaFin,
      estado: "RESERVADA",
    }),
  );
}

/** Cancela una reserva pendiente que todavía no empieza. */
export async function cancelarReservaDeSala(reservaId: string): Promise<ReservaDeSala> {
  const reserva = await reservaDe(reservaId);
  if (reserva.estado !== "RESERVADA") {
    throw new ErrorDeNegocio("Solo se cancela una reserva pendiente.");
  }
  if (reservaEmpezo(reserva, contextoDatos().ahora)) {
    throw new ErrorDeNegocio("La reserva ya empezó: no se puede cancelar.");
  }
  return enSucursalDe(reserva.sucursalId, () =>
    repoReservasDeSala.actualizar(reserva.id, { estado: "CANCELADA" }),
  );
}

/** Check-in en el horario de la reserva o hasta 15 minutos antes. */
export async function checkInDeReserva(reservaId: string): Promise<ReservaDeSala> {
  const reserva = await reservaDe(reservaId);
  const { ahora } = contextoDatos();
  const motivo = puedeHacerCheckIn(reserva, ahora);
  if (motivo) throw new ErrorDeNegocio(motivo);
  return enSucursalDe(reserva.sucursalId, () =>
    repoReservasDeSala.actualizar(reserva.id, { estado: "EN_CURSO", checkInEl: ahora }),
  );
}

/** Check-out de una reserva en curso. */
export async function checkOutDeReserva(reservaId: string): Promise<ReservaDeSala> {
  const reserva = await reservaDe(reservaId);
  const motivo = puedeHacerCheckOut(reserva);
  if (motivo) throw new ErrorDeNegocio(motivo);
  const { ahora } = contextoDatos();
  return enSucursalDe(reserva.sucursalId, () =>
    repoReservasDeSala.actualizar(reserva.id, {
      estado: "COMPLETADA",
      checkOutEl: ahora,
    }),
  );
}

/** Registra la llegada de un visitante a la sede, con la hora del contexto. */
export async function registrarVisita(
  entrada: EntradaDeVisita,
): Promise<VisitaDeRecepcion> {
  const sede = (await repoSedesDeEspacios.listarTodas()).find(
    (s) => s.id === entrada.sedeId,
  );
  if (!sede) throw new ErrorDeNegocio("No se encontró la sede.");
  const nombre = entrada.nombre.trim();
  const anfitrion = entrada.anfitrion.trim();
  const motivo = entrada.motivo.trim();
  if (!nombre) throw new ErrorDeNegocio("Escribe el nombre del visitante.");
  if (!anfitrion) throw new ErrorDeNegocio("Escribe a quién visita.");
  if (!motivo) throw new ErrorDeNegocio("Escribe el motivo de la visita.");
  const empresa = entrada.empresa?.trim();
  const gafete = entrada.gafete?.trim();
  return enSucursalDe(sede.sucursalId, () =>
    repoVisitas.crear({
      sucursalId: sede.sucursalId,
      sedeId: sede.id,
      nombre,
      ...(empresa ? { empresa } : {}),
      anfitrion,
      motivo,
      ...(gafete ? { gafete } : {}),
      llegadaEl: contextoDatos().ahora,
    }),
  );
}

/** Registra la salida de un visitante que sigue dentro. */
export async function registrarSalidaDeVisita(
  visitaId: string,
): Promise<VisitaDeRecepcion> {
  const visita = (await repoVisitas.listarTodas()).find((v) => v.id === visitaId);
  if (!visita) throw new ErrorDeNegocio("No se encontró la visita.");
  if (visita.salidaEl !== undefined) {
    throw new ErrorDeNegocio(`${visita.nombre} ya registró su salida.`);
  }
  return enSucursalDe(visita.sucursalId, () =>
    repoVisitas.actualizar(visita.id, { salidaEl: contextoDatos().ahora }),
  );
}
