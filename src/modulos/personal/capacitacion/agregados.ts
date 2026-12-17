import type { FechaISO } from "@/nucleo/tipos";

import {
  estadoDeParticipacion,
  sePuedeRegistrar,
  type EstadoDeParticipacion,
} from "../dominio/cumplimiento";
import type { Curso, Empleado, Participacion } from "../dominio/tipos";

/** Una participación con los nombres de su empleado y su curso, y su estado de hoy. */
export interface FilaParticipacion {
  participacion: Participacion;
  empleado: string;
  numero: string;
  curso: string;
  estado: EstadoDeParticipacion;
  /** Sin resultado y con su fecha ya llegada: se puede registrar. */
  registrable: boolean;
}

/** Las filas de la vista «Participaciones», de la fecha más reciente a la más antigua. */
export function filasDeParticipaciones(
  participaciones: readonly Participacion[],
  empleados: readonly Empleado[],
  cursos: readonly Curso[],
  hoy: FechaISO,
): FilaParticipacion[] {
  const empleadoPorId = new Map(empleados.map((e) => [e.id, e]));
  const cursoPorId = new Map(cursos.map((c) => [c.id, c]));
  return participaciones
    .map((participacion): FilaParticipacion => {
      const empleado = empleadoPorId.get(participacion.empleadoId);
      const estado = estadoDeParticipacion(participacion, hoy);
      return {
        participacion,
        empleado: empleado?.nombre ?? participacion.empleadoId,
        numero: empleado?.numero ?? "",
        curso: cursoPorId.get(participacion.cursoId)?.nombre ?? participacion.cursoId,
        estado,
        registrable: sePuedeRegistrar(participacion, hoy),
      };
    })
    .sort((a, b) =>
      b.participacion.programadaPara.localeCompare(a.participacion.programadaPara),
    );
}

/** Cuántas filas hay de cada estado. */
export function conteoPorEstado(
  filas: readonly FilaParticipacion[],
): Record<EstadoDeParticipacion, number> {
  const conteo: Record<EstadoDeParticipacion, number> = {
    PROGRAMADA: 0,
    POR_REGISTRAR: 0,
    CUMPLIDA: 0,
    NO_CUMPLIDA: 0,
  };
  for (const fila of filas) conteo[fila.estado] += 1;
  return conteo;
}
