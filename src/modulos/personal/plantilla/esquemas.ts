import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { DatosDeEmpleado, Empleado } from "../dominio/tipos";

/**
 * Alta y edición de un empleado (paso 8 del sub-plan 16b). Un importe vacío
 * se captura como `""` y se rechaza con su mensaje; el usuario ligado es
 * opcional (`""` es «sin usuario»).
 */
export const esquemaEmpleado = z.object({
  nombre: z.string().trim().min(1, "Escribe el nombre.").max(80, "Hasta 80 caracteres."),
  puesto: z.string().trim().min(1, "Escribe el puesto.").max(60, "Hasta 60 caracteres."),
  departamento: z
    .string()
    .trim()
    .min(1, "Escribe el departamento.")
    .max(60, "Hasta 60 caracteres."),
  zona: z.string().trim().min(1, "Escribe la zona.").max(60, "Hasta 60 caracteres."),
  sueldoMensual: z
    .union([z.number(), z.literal("")])
    .pipe(
      z
        .number({ error: "Escribe el sueldo mensual." })
        .positive("El sueldo mensual debe ser mayor a cero."),
    ),
  ingreso: z.iso.date("Elige la fecha de ingreso."),
  usuarioId: z.string(),
});

export type EmpleadoFormulario = z.input<typeof esquemaEmpleado>;
export type EmpleadoValidado = z.output<typeof esquemaEmpleado>;

/** Los valores del formulario: los del empleado o, en el alta, vacíos con ingreso hoy. */
export function formularioDeEmpleado(
  empleado: Empleado | undefined,
  hoy: FechaISO,
): EmpleadoFormulario {
  return {
    nombre: empleado?.nombre ?? "",
    puesto: empleado?.puesto ?? "",
    departamento: empleado?.departamento ?? "",
    zona: empleado?.zona ?? "",
    sueldoMensual: empleado?.sueldoMensual ?? "",
    ingreso: empleado?.ingreso ?? hoy,
    usuarioId: empleado?.usuarioId ?? "",
  };
}

export function datosDeEmpleado(valores: EmpleadoValidado): DatosDeEmpleado {
  return { ...valores, usuarioId: valores.usuarioId || undefined };
}
