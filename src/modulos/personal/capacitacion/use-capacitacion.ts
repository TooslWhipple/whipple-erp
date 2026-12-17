"use client";

import { useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { repoCursos, repoEmpleados, repoParticipaciones } from "../datos/repositorios";
import { participacionesDelPeriodo } from "../dominio/cumplimiento";
import type { Curso, Empleado, Participacion } from "../dominio/tipos";

export interface DatosDeCapacitacion {
  hoy: FechaISO;
  empleados: Empleado[];
  cursos: Curso[];
  /** Todas las de la sucursal activa (o de todas con «Todas»). */
  participaciones: Participacion[];
  /** Las del periodo de cumplimiento, hasta hoy. */
  delPeriodo: Participacion[];
  /** Las programadas después de hoy. */
  futuras: Participacion[];
  /** Hasta que las tres listas cargan sin error no se decide nada. */
  listo: boolean;
  cargando: boolean;
  error: Error | null;
}

/**
 * Empleados, cursos y participaciones de la sucursal activa para las tres
 * vistas de capacitación, con el periodo de cumplimiento recortado una sola vez.
 */
export function useCapacitacion(): DatosDeCapacitacion {
  const hoy = hoyReal();
  const empleados = useLista(repoEmpleados);
  const cursos = useLista(repoCursos);
  const participaciones = useLista(repoParticipaciones);
  const listas = [empleados, cursos, participaciones];
  const cargando = listas.some((lista) => lista.cargando);
  const error = listas.find((lista) => lista.error)?.error ?? null;
  const { delPeriodo, futuras } = participacionesDelPeriodo(participaciones.datos, hoy);
  return {
    hoy,
    empleados: empleados.datos,
    cursos: cursos.datos,
    participaciones: participaciones.datos,
    delPeriodo,
    futuras,
    listo: !cargando && error === null,
    cargando,
    error,
  };
}
