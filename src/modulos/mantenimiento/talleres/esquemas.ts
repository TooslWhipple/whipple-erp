import { z } from "zod";

/** Ingreso de un activo a un taller. */
export const esquemaIngreso = z.object({
  activoId: z.string().min(1, "Elige el activo."),
  sedeId: z.string().min(1, "Elige el taller."),
  motivo: z
    .string()
    .trim()
    .min(1, "Escribe el motivo.")
    .max(300, "Hasta 300 caracteres."),
});

export type IngresoFormulario = z.infer<typeof esquemaIngreso>;

/** Diagnóstico de un activo por diagnosticar. */
export const esquemaDiagnostico = z.object({
  diagnostico: z
    .string()
    .trim()
    .min(1, "Escribe el diagnóstico.")
    .max(500, "Hasta 500 caracteres."),
});

export type DiagnosticoFormulario = z.infer<typeof esquemaDiagnostico>;
