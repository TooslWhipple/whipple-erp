"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useTitularDePortal } from "@/nucleo/sesion/use-titular-de-portal";
import type { FechaISO } from "@/nucleo/tipos";

import { leerDatosDelPortalInversionista } from "../datos/lectura";
import type { DatosDelPortalInversionista } from "../dominio/tipos";

export interface EstadoDelPortalInversionista {
  /** La sesión ya cargó y no tiene inversionista: ni ligado ni por supervisar el portal. */
  sinInversionista: boolean;
  datos?: DatosDelPortalInversionista;
  cargando: boolean;
  error: Error | null;
  hoy: FechaISO;
}

/**
 * Los datos del portal del inversionista de la sesión. La clave lleva el
 * inversionista y el día. Sin inversionista (ni ligado ni por supervisar) no se lee nada.
 */
export function usePortalInversionista(): EstadoDelPortalInversionista {
  const titular = useTitularDePortal("inversionista");
  const inversionistaId = titular.titularId;
  const hoy = hoyReal();
  const consulta = useConsulta(
    ["portal-de-inversionistas", inversionistaId ?? "", hoy],
    async () =>
      inversionistaId ? leerDatosDelPortalInversionista(inversionistaId, hoy) : null,
  );
  return {
    sinInversionista: titular.sinTitular,
    ...(consulta.datos ? { datos: consulta.datos } : {}),
    cargando: titular.cargando || (inversionistaId !== undefined && consulta.cargando),
    error: consulta.error,
    hoy,
  };
}
