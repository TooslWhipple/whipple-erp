import { z } from "zod";

/** Cierre del día: el efectivo que entrega el asesor (puede ser cero) y una nota opcional. */
export const esquemaCierre = z.object({
  efectivoEntregado: z
    .number({ error: "Escribe el efectivo que entregas; puede ser 0." })
    .min(0, "El efectivo entregado no puede ser negativo."),
  notas: z.string().trim().max(300, "Usa hasta 300 caracteres."),
});

export type CierreFormulario = z.input<typeof esquemaCierre>;

/** Integrar un cierre: la cuenta bancaria donde se deposita el efectivo. */
export const esquemaIntegrar = z.object({
  cuentaBancariaId: z.string().min(1, "Elige la cuenta bancaria."),
});

export type IntegrarFormulario = z.input<typeof esquemaIntegrar>;
