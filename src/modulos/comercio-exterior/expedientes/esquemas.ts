import { z } from "zod";

import {
  MENSAJE_FRACCION_INVALIDA,
  MENSAJE_PEDIMENTO_INVALIDO,
  validarFraccion,
  validarPedimento,
} from "../dominio/expedientes";

/** Alta de un expediente: el embarque y su agente aduanal. */
export const esquemaAltaExpediente = z.object({
  embarqueId: z.string().min(1, "Elige el embarque."),
  agenteAduanal: z
    .string()
    .trim()
    .min(1, "Escribe el agente aduanal.")
    .max(120, "Hasta 120 caracteres."),
});

export type AltaExpedienteFormulario = z.infer<typeof esquemaAltaExpediente>;

/** El número de pedimento que exige marcar el pedimento como recibido. */
export const esquemaPedimento = z.object({
  pedimento: z.string().refine(validarPedimento, MENSAJE_PEDIMENTO_INVALIDO),
});

export type PedimentoFormulario = z.infer<typeof esquemaPedimento>;

/** La fracción arancelaria que exige marcar la clasificación como revisada. */
export const esquemaFraccion = z.object({
  fraccionArancelaria: z.string().refine(validarFraccion, MENSAJE_FRACCION_INVALIDA),
});

export type FraccionFormulario = z.infer<typeof esquemaFraccion>;
