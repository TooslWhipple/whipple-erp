import { z } from "zod";

/** Metas de un año: una meta mensual mayor que cero por vendedor. */
export const esquemaMetas = z.object({
  anio: z.number().int(),
  metas: z.array(
    z.object({
      vendedorId: z.string(),
      metaMensual: z
        .number({ error: "Escribe la meta mensual." })
        .gt(0, "La meta mensual debe ser mayor que cero."),
    }),
  ),
});

export type MetasFormulario = z.infer<typeof esquemaMetas>;
