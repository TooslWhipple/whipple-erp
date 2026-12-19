import { z } from "zod";

/** Gasolina adicional: el importe que se pide y por qué. */
export const esquemaGasolina = z.object({
  monto: z
    .number({ error: "Escribe el importe que necesitas." })
    .refine((monto) => Number.isFinite(monto) && monto > 0, {
      message: "El importe debe ser mayor que cero.",
    }),
  motivo: z
    .string()
    .trim()
    .min(1, "Escribe por qué necesitas gasolina adicional.")
    .max(300, "Usa un motivo de hasta 300 caracteres."),
});

export type GasolinaFormulario = z.infer<typeof esquemaGasolina>;

export const GASOLINA_VACIA: GasolinaFormulario = { monto: Number.NaN, motivo: "" };
