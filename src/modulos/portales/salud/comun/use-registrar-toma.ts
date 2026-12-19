"use client";

import { useMutacion } from "@/nucleo/datos/hooks";

import { registrarToma } from "../datos/servicios";
import type { HoraDelDia } from "../dominio/tipos";

/**
 * Registrar la toma de un horario sugerido de hoy, para «Mi salud» y «Mi
 * tratamiento». El botón se desactiva solo mientras la mutación está pendiente.
 */
export function useRegistrarToma() {
  return useMutacion({
    ejecutar: ({
      pacienteId,
      indicacionId,
      hora,
    }: {
      pacienteId: string;
      indicacionId: string;
      hora: HoraDelDia;
    }) => registrarToma(pacienteId, indicacionId, hora),
    exito: (toma) => `Toma de las ${toma.hora} registrada.`,
  });
}
