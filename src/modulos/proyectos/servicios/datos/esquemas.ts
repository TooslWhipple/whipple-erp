import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import { LINEAS_DE_SERVICIO, TIPOS_DE_SERVICIO } from "../dominio/servicios";

/*
 * Alta de un servicio (paso 7 del sub-plan 16). El folio, las etapas y el
 * surtido no se capturan: los pone `crearServicio`. La misma validación la
 * aplica el servicio, así que la regla vive en un solo lugar.
 */

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const esquemaPartida = z.object({
  descripcion: z
    .string()
    .trim()
    .min(1, "Describe la partida.")
    .max(120, "Usa una descripción de hasta 120 caracteres."),
  requerido: z
    .number({ error: "Escribe la cantidad requerida." })
    .positive("La cantidad requerida debe ser mayor que cero."),
});

export const esquemaServicio = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, "Escribe el nombre del servicio.")
      .max(120, "Usa un nombre de hasta 120 caracteres."),
    clienteId: z.string().min(1, "Elige el cliente."),
    tipo: z.enum(TIPOS_DE_SERVICIO, { error: "Elige el tipo de servicio." }),
    linea: z.enum(LINEAS_DE_SERVICIO, { error: "Elige la línea de servicio." }),
    zona: z.string().trim().min(1, "Elige la zona."),
    responsableId: z.string().min(1, "Elige al responsable."),
    inicio: z.string().regex(PATRON_FECHA, "Elige la fecha de inicio."),
    fin: z.string().regex(PATRON_FECHA, "Elige la fecha de fin."),
    importe: z
      .number({ error: "Escribe el importe; puede ser 0." })
      .min(0, "El importe no puede ser negativo."),
    activoIds: z.array(z.string()),
    partidas: z.array(esquemaPartida),
  })
  .superRefine((valores, contexto) => {
    if (
      PATRON_FECHA.test(valores.inicio) &&
      PATRON_FECHA.test(valores.fin) &&
      valores.fin < valores.inicio
    ) {
      contexto.addIssue({
        code: "custom",
        path: ["fin"],
        message: "El fin no puede ser anterior al inicio.",
      });
    }
  });

export type ServicioFormulario = z.input<typeof esquemaServicio>;
export type EntradaServicio = z.output<typeof esquemaServicio>;

/** Valores de un alta: inicio hoy, sin equipos ni partidas. */
export function servicioVacio(hoy: FechaISO): ServicioFormulario {
  return {
    nombre: "",
    clienteId: "",
    tipo: "SERVICIO_BAJO_CONTRATO",
    linea: "MANTENIMIENTO",
    zona: "",
    responsableId: "",
    inicio: hoy,
    fin: hoy,
    importe: Number.NaN,
    activoIds: [],
    partidas: [],
  };
}

/** Una partida nueva del formulario: sin cantidad hasta que se escriba. */
export function partidaVacia(): ServicioFormulario["partidas"][number] {
  return { descripcion: "", requerido: Number.NaN };
}
