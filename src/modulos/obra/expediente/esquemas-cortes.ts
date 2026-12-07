import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import {
  erroresEstimacion,
  type EntradaEstimacion,
  type ErroresEstimacion,
} from "../dominio/estimaciones";
import {
  errorComentarioRechazo,
  erroresCorte,
  type EntradaCorte,
  type ErroresCorte,
} from "../dominio/obra";
import type { ContratoObra, CorteSemanal, EstimacionObra } from "../dominio/tipos";

/** Lo que teclea quien captura: un texto por concepto, tal cual lo escribió. */
export type VolumenesTexto = Readonly<Record<string, string>>;

/** Texto vacío: 0; un texto que no es número se conserva como `NaN` para que falle la regla. */
export function volumenDeTexto(texto: string | undefined): number {
  return texto === undefined || texto.trim() === "" ? 0 : Number(texto.replace(/,/g, ""));
}

/** Convierte lo tecleado en la entrada que entiende el dominio. */
export function entradaDeCaptura(
  contrato: ContratoObra,
  semana: FechaISO,
  textos: VolumenesTexto,
  nota?: string,
): EntradaCorte {
  return {
    contratoObraId: contrato.id,
    semana,
    volumenes: contrato.conceptos.map((c) => ({
      conceptoId: c.id,
      volumen: volumenDeTexto(textos[c.id]),
    })),
    ...(nota !== undefined && nota.trim() !== "" ? { nota: nota.trim() } : {}),
  };
}

/** Errores de la captura: las reglas son las de `dominio/obra.ts`; aquí solo se traduce la entrada. */
export function validarCaptura(
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
  semana: FechaISO,
  textos: VolumenesTexto,
): ErroresCorte {
  return erroresCorte(contrato, cortes, entradaDeCaptura(contrato, semana, textos));
}

/**
 * Formulario de captura de un corte. Los errores de cada volumen salen de
 * `erroresCorte` y se ponen bajo su campo.
 */
export function esquemaCorte(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
) {
  return z
    .object({
      contratoId: z.string().min(1, "Elige el contrato."),
      semana: z.string().min(1, "Elige la semana."),
      volumenes: z.record(z.string(), z.string()),
      nota: z.string().max(500, "Usa una nota de hasta 500 caracteres."),
    })
    .superRefine((valores, contexto) => {
      const contrato = contratos.find((c) => c.id === valores.contratoId);
      if (!contrato) {
        contexto.addIssue({
          code: "custom",
          path: ["contratoId"],
          message: "Elige el contrato.",
        });
        return;
      }
      if (valores.semana === "") return;
      const errores = validarCaptura(contrato, cortes, valores.semana, valores.volumenes);
      if (errores.semana) {
        contexto.addIssue({ code: "custom", path: ["semana"], message: errores.semana });
      }
      for (const [conceptoId, mensaje] of Object.entries(errores.volumenes)) {
        contexto.addIssue({
          code: "custom",
          path: ["volumenes", conceptoId],
          message: mensaje,
        });
      }
      if (errores.general) {
        contexto.addIssue({
          code: "custom",
          path: ["volumenes"],
          message: errores.general,
        });
      }
    });
}

type EsquemaCorte = ReturnType<typeof esquemaCorte>;
export type CorteFormulario = z.input<EsquemaCorte>;
export type CorteValidado = z.output<EsquemaCorte>;

/** Rechazo de un corte o una estimación: el motivo es obligatorio. */
export const esquemaRechazo = z.object({
  comentario: z.string().superRefine((comentario, contexto) => {
    const error = errorComentarioRechazo(comentario);
    if (error) contexto.addIssue({ code: "custom", message: error });
  }),
});

export type RechazoFormulario = z.input<typeof esquemaRechazo>;

/** Convierte lo tecleado en la estimación que entiende el dominio. */
export function entradaDeEstimacion(
  contrato: ContratoObra,
  textos: VolumenesTexto,
  nota?: string,
): EntradaEstimacion {
  return {
    contratoObraId: contrato.id,
    volumenes: contrato.conceptos.map((c) => ({
      conceptoId: c.id,
      volumen: volumenDeTexto(textos[c.id]),
    })),
    ...(nota !== undefined && nota.trim() !== "" ? { nota: nota.trim() } : {}),
  };
}

/** Errores de la estimación: la regla (no pasar de lo validado) vive en `dominio/estimaciones.ts`. */
export function validarEstimacion(
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  textos: VolumenesTexto,
  hoy: FechaISO,
): ErroresEstimacion {
  return erroresEstimacion(
    contrato,
    cortes,
    estimaciones,
    entradaDeEstimacion(contrato, textos),
    hoy,
  );
}

/** Formulario de una estimación: contrato, volumen por concepto y nota. */
export function esquemaEstimacion(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
) {
  return z
    .object({
      contratoId: z.string().min(1, "Elige el contrato."),
      volumenes: z.record(z.string(), z.string()),
      nota: z.string().max(500, "Usa una nota de hasta 500 caracteres."),
    })
    .superRefine((valores, contexto) => {
      const contrato = contratos.find((c) => c.id === valores.contratoId);
      if (!contrato) {
        contexto.addIssue({
          code: "custom",
          path: ["contratoId"],
          message: "Elige el contrato.",
        });
        return;
      }
      const errores = validarEstimacion(
        contrato,
        cortes,
        estimaciones,
        valores.volumenes,
        hoy,
      );
      for (const [conceptoId, mensaje] of Object.entries(errores.volumenes)) {
        contexto.addIssue({
          code: "custom",
          path: ["volumenes", conceptoId],
          message: mensaje,
        });
      }
      if (errores.general) {
        contexto.addIssue({
          code: "custom",
          path: ["volumenes"],
          message: errores.general,
        });
      }
    });
}

type EsquemaEstimacion = ReturnType<typeof esquemaEstimacion>;
export type EstimacionFormulario = z.input<EsquemaEstimacion>;
export type EstimacionValidada = z.output<EsquemaEstimacion>;
