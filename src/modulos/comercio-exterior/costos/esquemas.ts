import { z } from "zod";

import { TIPO_DE_CAMBIO_POR_OMISION } from "@/modulos/ventas";

import type { EntradaLineaDeCosto } from "../datos/servicios-costos";
import { MONEDAS_DE_COSTO, validarLinea } from "../dominio/costos";
import type { ConceptoDeCosto, LineaDeCosto } from "../dominio/tipos";

/**
 * Captura de una línea de costo (decisiones 9 y 10): montos no negativos,
 * tipo de cambio mayor que cero y 1 en pesos, con las reglas de
 * `validarLinea` (una sola fuente).
 */
export const esquemaLineaDeCosto = z
  .object({
    moneda: z.enum(MONEDAS_DE_COSTO),
    tipoCambio: z.number({ error: "Escribe el tipo de cambio." }),
    presupuesto: z.number({ error: "Escribe el presupuesto." }),
    /** Sin valor hasta que el concepto se factura. */
    real: z.number({ error: "Escribe el costo real o déjalo vacío." }).optional(),
  })
  .superRefine((valores, ctx) => {
    const error = validarLinea(valores);
    if (error) {
      ctx.addIssue({ code: "custom", message: error.motivo, path: [error.campo] });
    }
  });

export type LineaFormulario = z.infer<typeof esquemaLineaDeCosto>;

/** Los valores del formulario: los de la línea o, sin ella, en pesos y sin montos. */
export function formularioDeLinea(linea: LineaDeCosto | undefined): LineaFormulario {
  if (linea) {
    return {
      moneda: linea.moneda,
      tipoCambio: linea.tipoCambio,
      presupuesto: linea.presupuesto,
      real: linea.real,
    };
  }
  return { moneda: "MXN", tipoCambio: 1, presupuesto: Number.NaN, real: undefined };
}

/** El tipo de cambio al cambiar de moneda: 1 en pesos; en dólares, el que haya o el de omisión. */
export function tipoDeCambioAlCambiarMoneda(
  moneda: LineaFormulario["moneda"],
  actual: number,
): number {
  if (moneda === "MXN") return 1;
  return Number.isFinite(actual) && actual !== 1 ? actual : TIPO_DE_CAMBIO_POR_OMISION;
}

export function entradaDeLinea(
  embarqueId: string,
  concepto: ConceptoDeCosto,
  valores: LineaFormulario,
): EntradaLineaDeCosto {
  return { embarqueId, concepto, ...valores };
}
