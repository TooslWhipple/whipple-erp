import { z } from "zod";

import { CONCEPTOS_DE_GASTO, type GastoDeCosteo } from "../dominio/costeo";
import { MAXIMO_ETIQUETAS, MINIMO_ETIQUETAS } from "../dominio/etiquetas";

/*
 * Formularios de Recepción de mercancía: los gastos del costeo y cuántas
 * etiquetas imprimir por partida. Las reglas son las del dominio (costeo y
 * etiquetas); aquí solo se validan los campos antes de llamar al servicio.
 */

export const esquemaCosteo = z
  .object({
    gastos: z.array(
      z.object({
        concepto: z.enum(CONCEPTOS_DE_GASTO, { error: "Elige el concepto." }),
        importe: z.number().optional(),
      }),
    ),
  })
  .superRefine((valores, contexto) => {
    if (valores.gastos.length === 0) {
      contexto.addIssue({
        code: "custom",
        path: ["gastos"],
        message: "Captura al menos un gasto.",
      });
    }
    valores.gastos.forEach((gasto, i) => {
      if (
        gasto.importe === undefined ||
        !Number.isFinite(gasto.importe) ||
        gasto.importe <= 0
      ) {
        contexto.addIssue({
          code: "custom",
          path: ["gastos", i, "importe"],
          message: "El importe debe ser mayor que cero.",
        });
      }
    });
  });

export type CosteoFormulario = z.infer<typeof esquemaCosteo>;

export const COSTEO_INICIAL: CosteoFormulario = {
  gastos: [{ concepto: "FLETE", importe: undefined }],
};

/** Los gastos que recibe el servicio; solo los que ya traen importe. */
export function gastosDeFormulario(valores: CosteoFormulario): GastoDeCosteo[] {
  return valores.gastos.flatMap((gasto) =>
    gasto.importe === undefined
      ? []
      : [{ concepto: gasto.concepto, importe: gasto.importe }],
  );
}

export const esquemaEtiquetas = z.object({
  cantidades: z.array(
    z
      .number({ error: "Escribe cuántas etiquetas." })
      .refine(
        (n) => Number.isInteger(n) && n >= MINIMO_ETIQUETAS && n <= MAXIMO_ETIQUETAS,
        `De ${MINIMO_ETIQUETAS} a ${MAXIMO_ETIQUETAS} etiquetas por partida.`,
      ),
  ),
});
