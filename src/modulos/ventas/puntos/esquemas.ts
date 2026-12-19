import { z } from "zod";

import { esquemaNumeroCapturado } from "../comun/numeros";
import {
  errorDeCanje,
  errorDePesosPorBloque,
  errorDePuntosPorBloque,
  errorDeValorDelPunto,
} from "../dominio/puntos";

/*
 * Formularios del programa de puntos (sub-plan 13 del catálogo 88): la
 * equivalencia de un tipo de venta y el canje. Las reglas son las del
 * dominio; el esquema solo las ubica en su campo.
 */

export const esquemaReglaDePuntos = z
  .object({
    pesosPorBloque: esquemaNumeroCapturado,
    puntosPorBloque: esquemaNumeroCapturado,
    valorDelPunto: esquemaNumeroCapturado,
  })
  .superRefine((valores, ctx) => {
    const reglas = [
      ["pesosPorBloque", errorDePesosPorBloque(valores.pesosPorBloque)],
      ["puntosPorBloque", errorDePuntosPorBloque(valores.puntosPorBloque)],
      ["valorDelPunto", errorDeValorDelPunto(valores.valorDelPunto)],
    ] as const;
    for (const [campo, mensaje] of reglas) {
      if (mensaje) ctx.addIssue({ code: "custom", path: [campo], message: mensaje });
    }
  });

export type ReglaFormulario = z.infer<typeof esquemaReglaDePuntos>;

/** El canje depende del saldo vigente del cliente. */
export function esquemaCanje(saldo: number) {
  return z
    .object({
      puntos: esquemaNumeroCapturado,
      referencia: z
        .string()
        .trim()
        .min(1, "Escribe la referencia del canje.")
        .max(120, "Usa una referencia de hasta 120 caracteres."),
    })
    .superRefine((valores, ctx) => {
      const mensaje = errorDeCanje(valores.puntos, saldo);
      if (mensaje) ctx.addIssue({ code: "custom", path: ["puntos"], message: mensaje });
    });
}

export type CanjeFormulario = z.infer<ReturnType<typeof esquemaCanje>>;
