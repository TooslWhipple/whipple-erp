"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { leerDatosDelPortalInversionista } from "../datos/lectura";
import type { DatosDelPortalInversionista } from "../dominio/tipos";

export interface EstadoDelPortalInversionista {
  /** La sesión ya cargó y su usuario no tiene inversionista ligado. */
  sinInversionista: boolean;
  datos?: DatosDelPortalInversionista;
  cargando: boolean;
  error: Error | null;
  hoy: FechaISO;
}

/**
 * Los datos del portal del inversionista de la sesión. La clave lleva el
 * inversionista y el día. Sin inversionista ligado no se lee nada.
 */
export function usePortalInversionista(): EstadoDelPortalInversionista {
  const sesion = useSesion();
  const inversionistaId = sesion.usuario?.inversionistaId;
  const hoy = hoyReal();
  const consulta = useConsulta(
    ["portal-de-inversionistas", inversionistaId ?? "", hoy],
    async () =>
      inversionistaId ? leerDatosDelPortalInversionista(inversionistaId, hoy) : null,
  );
  return {
    sinInversionista:
      !sesion.cargando && sesion.usuario !== undefined && !inversionistaId,
    ...(consulta.datos ? { datos: consulta.datos } : {}),
    cargando: sesion.cargando || (inversionistaId !== undefined && consulta.cargando),
    error: consulta.error,
    hoy,
  };
}
