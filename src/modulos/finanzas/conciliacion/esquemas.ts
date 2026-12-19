import { z } from "zod";

/** Identificar a mano un depósito: solo hace falta el cliente (decisión 6 del sub-plan 07). */
export const esquemaIdentificar = z.object({
  clienteId: z.string().min(1, "Elige el cliente que hizo el depósito."),
});

export type IdentificarFormulario = z.input<typeof esquemaIdentificar>;

export const IDENTIFICAR_VACIO: IdentificarFormulario = { clienteId: "" };
