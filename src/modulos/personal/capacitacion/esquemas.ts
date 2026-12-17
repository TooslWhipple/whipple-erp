import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import { CAUSAS, RESULTADOS } from "../dominio/cumplimiento";
import type { CausaDeIncumplimiento, Curso, DatosDeCurso } from "../dominio/tipos";

/*
 * Formularios de capacitación (pasos 10 y 11 del sub-plan 16b): programar una
 * participación, registrar su resultado y dar de alta o editar un curso.
 */

export const esquemaProgramar = z.object({
  empleadoId: z.string().min(1, "Elige el empleado."),
  cursoId: z.string().min(1, "Elige el curso."),
  programadaPara: z.iso.date("Elige la fecha del curso."),
});

export type ProgramarFormulario = z.infer<typeof esquemaProgramar>;

export function programarVacio(hoy: FechaISO): ProgramarFormulario {
  return { empleadoId: "", cursoId: "", programadaPara: hoy };
}

/** La causa es obligatoria si no se cumplió y no va si se cumplió. */
export const esquemaResultado = z
  .object({
    resultado: z.enum(RESULTADOS, { error: "Elige si se cumplió." }),
    causa: z.union([z.literal(""), z.enum(CAUSAS)], {
      error: "Elige una de las causas de la lista.",
    }),
  })
  .superRefine((valores, contexto) => {
    if (valores.resultado === "NO_CUMPLIDA" && valores.causa === "") {
      contexto.addIssue({
        code: "custom",
        path: ["causa"],
        message: "Elige la causa de que no se cumpliera.",
      });
    }
    if (valores.resultado === "CUMPLIDA" && valores.causa !== "") {
      contexto.addIssue({
        code: "custom",
        path: ["causa"],
        message: "Una participación cumplida no lleva causa.",
      });
    }
  });

export type ResultadoFormulario = z.infer<typeof esquemaResultado>;

export const RESULTADO_VACIO: ResultadoFormulario = { resultado: "CUMPLIDA", causa: "" };

export function causaDeFormulario(
  valores: ResultadoFormulario,
): CausaDeIncumplimiento | undefined {
  return valores.causa === "" ? undefined : valores.causa;
}

/** La vigencia vacía es «no vence»; con valor, meses enteros mayores a cero. */
export const esquemaCurso = z.object({
  clave: z.string().trim().min(1, "Escribe la clave.").max(12, "Hasta 12 caracteres."),
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre del curso.")
    .max(80, "Hasta 80 caracteres."),
  obligatorio: z.boolean(),
  vigenciaMeses: z
    .union([z.literal(""), z.number()])
    .refine(
      (meses) => meses === "" || (Number.isInteger(meses) && meses > 0),
      "La vigencia es un número entero de meses mayor a cero; déjala vacía si el curso no vence.",
    ),
  activo: z.boolean(),
});

export type CursoFormulario = z.infer<typeof esquemaCurso>;

export function formularioDeCurso(curso: Curso | undefined): CursoFormulario {
  return {
    clave: curso?.clave ?? "",
    nombre: curso?.nombre ?? "",
    obligatorio: curso?.obligatorio ?? false,
    vigenciaMeses: curso?.vigenciaMeses ?? "",
    activo: curso?.activo ?? true,
  };
}

export function datosDeCurso(valores: CursoFormulario): DatosDeCurso {
  return {
    ...valores,
    vigenciaMeses: valores.vigenciaMeses === "" ? undefined : valores.vigenciaMeses,
  };
}
