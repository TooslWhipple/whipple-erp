import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaDePesaje } from "../datos/servicios";
import type { TipoDePesaje } from "../dominio/tipos";

/**
 * Registro de un pesaje (paso 8 del sub-plan 19). Un peso vacío se captura
 * como `NaN` (`valueAsNumber`) y se rechaza con su mensaje; la fecha va en
 * formato ISO. Las reglas del ciclo (reimplante único, fecha dentro del
 * ciclo) las aplica el servicio.
 */
export const esquemaPesaje = z.object({
  tipo: z.enum(["INGRESO", "REIMPLANTE", "RUTINA", "SALIDA"], {
    error: "Elige el tipo de pesaje.",
  }),
  fecha: z.iso.date("Elige la fecha del pesaje."),
  pesoPromedio: z
    .number({ error: "Escribe el peso promedio." })
    .refine((peso) => Number.isFinite(peso) && peso > 0, {
      message: "El peso promedio debe ser mayor a cero.",
    }),
});

export type PesajeFormulario = z.input<typeof esquemaPesaje>;
export type PesajeValidado = z.output<typeof esquemaPesaje>;

/** Valores iniciales: el tipo fijo o rutina, fecha de hoy y peso vacío. */
export function formularioDePesaje(tipo: TipoDePesaje, hoy: FechaISO): PesajeFormulario {
  return { tipo, fecha: hoy, pesoPromedio: Number.NaN };
}

export function entradaDePesaje(
  cicloId: string,
  valores: PesajeValidado,
): EntradaDePesaje {
  return { cicloId, ...valores };
}
