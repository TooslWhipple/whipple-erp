import { z } from "zod";

import { esHoraValida } from "@/modulos/logistica";

import type { EntradaDeCita } from "../dominio/tipos";

/** Caracteres mínimos del motivo de una cita. */
export const MINIMO_MOTIVO = 3;

/**
 * «Agendar cita» (decisión 4 del sub-plan 20b): un médico, una fecha, uno de
 * sus horarios «HH:MM» y el motivo. Que el horario esté libre lo decide
 * `motivoParaNoAgendar`, con los ocupados de la lectura.
 */
export const esquemaAgendar = z.object({
  medicoId: z.string().min(1, "Elige un médico."),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha."),
  hora: z.string().refine(esHoraValida, "Elige uno de los horarios."),
  motivo: z
    .string()
    .trim()
    .min(MINIMO_MOTIVO, `Escribe el motivo con al menos ${MINIMO_MOTIVO} caracteres.`)
    .max(200, "Usa hasta 200 caracteres."),
});

export type AgendarFormulario = z.infer<typeof esquemaAgendar>;

/** El formulario vacío: lo que captura el paciente no se precarga. */
export const AGENDAR_VACIO: AgendarFormulario = {
  medicoId: "",
  fecha: "",
  hora: "",
  motivo: "",
};

export function entradaDeCita(valores: AgendarFormulario): EntradaDeCita {
  return { ...valores };
}
