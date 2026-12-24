"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useTitularDePortal } from "@/nucleo/sesion/use-titular-de-portal";

import { leerDatosDeSalud } from "../datos/lectura";
import type { EstadoDeLaAppDeSalud } from "../dominio/tipos";

/**
 * Los datos de la app de salud del paciente de la sesión. La clave lleva el
 * paciente y el día. Sin paciente (ni ligado ni por supervisar) no se lee nada.
 */
export function useAppDeSalud(): EstadoDeLaAppDeSalud {
  const titular = useTitularDePortal("paciente");
  const pacienteId = titular.titularId;
  const hoy = hoyReal();
  const consulta = useConsulta(["app-de-salud", pacienteId ?? "", hoy], async () =>
    pacienteId ? leerDatosDeSalud(pacienteId, hoy) : null,
  );
  return {
    sinPaciente: titular.sinTitular,
    ...(consulta.datos ? { datos: consulta.datos } : {}),
    cargando: titular.cargando || (pacienteId !== undefined && consulta.cargando),
    error: consulta.error,
    hoy,
  };
}
