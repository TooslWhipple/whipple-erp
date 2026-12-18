import { z } from "zod";

import { formatCantidad } from "@/nucleo/formato";

import { LARGO_MINIMO_DE_NOTA } from "../dominio/encuestas";

/** Formulario del seguimiento de un detractor: la nota es obligatoria. */
export const esquemaSeguimiento = z.object({
  nota: z
    .string()
    .trim()
    .min(
      LARGO_MINIMO_DE_NOTA,
      `Escribe al menos ${formatCantidad(LARGO_MINIMO_DE_NOTA, "letra", "letras")}.`,
    )
    .max(300, "Usa una nota de hasta 300 letras."),
});

export type SeguimientoFormulario = z.infer<typeof esquemaSeguimiento>;

export const SEGUIMIENTO_INICIAL: SeguimientoFormulario = { nota: "" };
