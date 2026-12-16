import { z } from "zod";

import { ETAPAS_DE_PEDIDO } from "@/modulos/compras";

import type { AvisoDelPortal } from "../datos/servicios";

/*
 * Formulario del aviso del proveedor (decisión 9 del sub-plan 10c): un texto,
 * y opcionales la etapa y la fecha estimada de llegada. Los opcionales vacíos
 * son `""` y salen como `undefined`. Que la etapa sea posterior a la actual lo
 * valida el servicio.
 */

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export const esquemaAvisoDelPortal = z.object({
  texto: z
    .string()
    .trim()
    .min(3, "Escribe al menos tres caracteres.")
    .max(300, "Hasta 300 caracteres."),
  etapa: z.union([z.literal(""), z.enum(ETAPAS_DE_PEDIDO)]),
  eta: z.union([
    z.literal(""),
    z.string().regex(PATRON_FECHA, "Elige una fecha válida."),
  ]),
});

export type AvisoDelPortalFormulario = z.infer<typeof esquemaAvisoDelPortal>;

export const AVISO_INICIAL: AvisoDelPortalFormulario = { texto: "", etapa: "", eta: "" };

/** El aviso que recibe el servicio. */
export function avisoDeFormulario(valores: AvisoDelPortalFormulario): AvisoDelPortal {
  return {
    texto: valores.texto,
    ...(valores.etapa === "" ? {} : { etapa: valores.etapa }),
    ...(valores.eta === "" ? {} : { eta: valores.eta }),
  };
}
