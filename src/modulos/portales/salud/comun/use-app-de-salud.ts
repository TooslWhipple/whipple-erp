"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { leerDatosDeSalud } from "../datos/lectura";
import type { EstadoDeLaAppDeSalud } from "../dominio/tipos";

/**
 * Los datos de la app de salud del paciente de la sesión. La clave lleva el
 * paciente y el día. Sin paciente ligado no se lee nada.
 */
export function useAppDeSalud(): EstadoDeLaAppDeSalud {
  const sesion = useSesion();
  const pacienteId = sesion.usuario?.pacienteId;
  const hoy = hoyReal();
  const consulta = useConsulta(["app-de-salud", pacienteId ?? "", hoy], async () =>
    pacienteId ? leerDatosDeSalud(pacienteId, hoy) : null,
  );
  return {
    sinPaciente: !sesion.cargando && sesion.usuario !== undefined && !pacienteId,
    ...(consulta.datos ? { datos: consulta.datos } : {}),
    cargando: sesion.cargando || (pacienteId !== undefined && consulta.cargando),
    error: consulta.error,
    hoy,
  };
}
