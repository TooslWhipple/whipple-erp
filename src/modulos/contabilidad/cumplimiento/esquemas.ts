import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaObligacion } from "../datos/servicios";
import type { Obligacion } from "../dominio/tipos";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Alta o edición de una obligación fiscal; una anual exige su mes límite. */
export const esquemaObligacion = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, "Escribe el nombre de la obligación.")
      .max(120, "Usa un nombre de hasta 120 caracteres."),
    periodicidad: z.enum(["MENSUAL", "ANUAL"]),
    diaLimite: z
      .number({ error: "Escribe el día límite, del 1 al 31." })
      .int("Usa un día completo, sin decimales.")
      .min(1, "El día límite va del 1 al 31.")
      .max(31, "El día límite va del 1 al 31."),
    diasGracia: z
      .number({ error: "Escribe los días de gracia; 0 si no hay." })
      .int("Usa días completos, sin decimales.")
      .min(0, "Los días de gracia van de 0 a 30.")
      .max(30, "Los días de gracia van de 0 a 30."),
    responsableId: z.string().min(1, "Elige al responsable."),
    mesLimite: z.number().int().min(1).max(12).nullable(),
  })
  .superRefine((valores, contexto) => {
    if (valores.periodicidad === "ANUAL" && valores.mesLimite === null) {
      contexto.addIssue({
        code: "custom",
        path: ["mesLimite"],
        message: "Elige el mes en que vence la obligación anual.",
      });
    }
  })
  .transform((valores): Omit<EntradaObligacion, "id"> => ({
    nombre: valores.nombre,
    periodicidad: valores.periodicidad,
    diaLimite: valores.diaLimite,
    diasGracia: valores.diasGracia,
    responsableId: valores.responsableId,
    mesLimite:
      valores.periodicidad === "ANUAL" ? (valores.mesLimite ?? undefined) : undefined,
  }));

export type ObligacionFormulario = z.input<typeof esquemaObligacion>;
export type ObligacionValidada = z.output<typeof esquemaObligacion>;

export function obligacionVacia(responsableId: string): ObligacionFormulario {
  return {
    nombre: "",
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsableId,
    mesLimite: null,
  };
}

export function formularioDeObligacion(obligacion: Obligacion): ObligacionFormulario {
  return {
    nombre: obligacion.nombre,
    periodicidad: obligacion.periodicidad,
    diaLimite: obligacion.diaLimite,
    diasGracia: obligacion.diasGracia,
    responsableId: obligacion.responsableId,
    mesLimite: obligacion.mesLimite ?? null,
  };
}

/** "Marcar como presentada": la fecha no puede ser futura; el acuse es opcional. */
export function esquemaPresentar(hoy: FechaISO) {
  return z.object({
    fecha: z
      .string()
      .regex(PATRON_FECHA, "Elige la fecha de presentación.")
      .refine((fecha) => fecha <= hoy, "La fecha de presentación no puede ser futura."),
    folioAcuse: z.string().trim().max(60, "Usa un folio de hasta 60 caracteres."),
  });
}

export type PresentarFormulario = z.input<ReturnType<typeof esquemaPresentar>>;
export type PresentarValidado = z.output<ReturnType<typeof esquemaPresentar>>;
