import { z } from "zod";

import {
  prePropuestaAjustada,
  type PrePropuesta,
} from "../dominio/licitaciones-de-venta";

/*
 * Formularios de las decisiones sobre una licitación de venta (sub-plan 13b
 * del catálogo 88). El esquema valida la forma; las reglas son las del
 * dominio, que el ajuste llama dentro de su refinamiento (decisión 48).
 */

/** Tope de la nota de un ajuste y del motivo de un descarte. */
export const MAXIMO_DE_NOTA = 240;

const notaAcotada = z
  .string()
  .max(MAXIMO_DE_NOTA, `Usa hasta ${MAXIMO_DE_NOTA} caracteres.`);

/** Ajuste de la pre-propuesta: alcance, la cantidad de cada partida en su orden y una nota. */
export function esquemaAjuste(prePropuesta: PrePropuesta) {
  return z
    .object({
      alcance: z.string(),
      // Vacía llega como `NaN` y la juzga la regla, para que el refinamiento siempre corra.
      cantidades: z.array(z.union([z.number(), z.nan()])),
      notaDeAjuste: notaAcotada,
    })
    .superRefine((valores, ctx) => {
      const resultado = prePropuestaAjustada(prePropuesta, valores);
      if (resultado.ok) return;
      ctx.addIssue({
        code: "custom",
        path:
          resultado.campo === "alcance"
            ? ["alcance"]
            : ["cantidades", resultado.indice ?? 0],
        message: resultado.error,
      });
    });
}

export type AjusteFormulario = z.infer<ReturnType<typeof esquemaAjuste>>;

export function ajusteDe(prePropuesta: PrePropuesta): AjusteFormulario {
  return {
    alcance: prePropuesta.alcance,
    cantidades: prePropuesta.partidas.map((p) => p.cantidad),
    notaDeAjuste: prePropuesta.notaDeAjuste ?? "",
  };
}

/** Descarte: el motivo vacío lo rechaza la regla del servicio (`errorDeDecision`). */
export const esquemaDescarte = z.object({ motivo: notaAcotada });

export type DescarteFormulario = z.infer<typeof esquemaDescarte>;
