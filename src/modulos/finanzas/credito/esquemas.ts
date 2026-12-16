import { z } from "zod";

import type { LineaDeCredito } from "../dominio/credito";

/** Alta o cambio de una línea de crédito: cliente, límite y plazo. */
export const esquemaLinea = z.object({
  clienteId: z.string().min(1, "Elige el cliente."),
  limite: z
    .number({ error: "Escribe el límite de la línea." })
    .positive("El límite debe ser mayor que cero."),
  plazoDias: z
    .number({ error: "Escribe el plazo en días." })
    .int("El plazo es en días enteros.")
    .min(1, "El plazo es de al menos un día.")
    .max(180, "El plazo es de hasta 180 días."),
});

export type LineaFormulario = z.input<typeof esquemaLinea>;

export function lineaVacia(): LineaFormulario {
  return { clienteId: "", limite: Number.NaN, plazoDias: 30 };
}

export function formularioDeLinea(linea: LineaDeCredito): LineaFormulario {
  return { clienteId: linea.clienteId, limite: linea.limite, plazoDias: linea.plazoDias };
}
