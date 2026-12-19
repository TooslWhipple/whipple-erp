import { z } from "zod";

import { TIPOS_REGLA, errorDeRegla } from "../dominio/precios";
import { META_CUMPLIMIENTO_MAXIMA, META_CUMPLIMIENTO_MINIMA } from "../dominio/rentas";
import type { ReglaActualizacion } from "../dominio/tipos";

/* ------------------------------------------------------------------- Regla */

/**
 * Formulario de una regla: los dos parámetros viven siempre en el formulario y
 * solo cuenta el del tipo elegido.
 */
export const esquemaRegla = z
  .object({
    tipo: z.enum(TIPOS_REGLA),
    puntos: z.number({ error: "Escribe los puntos sobre el INPC." }),
    porcentajeFijo: z.number({ error: "Escribe el porcentaje fijo." }),
    cuando: z.enum(["ENERO", "ANIVERSARIO"]),
    modo: z.enum(["AUTOMATICO", "SEMIAUTOMATICO"]),
  })
  .superRefine((valores, contexto) => {
    const error = errorDeRegla(reglaDeFormulario(valores));
    if (error) {
      contexto.addIssue({
        code: "custom",
        path: [valores.tipo === "INPC_PTS" ? "puntos" : "porcentajeFijo"],
        message: error,
      });
    }
  });

export type ReglaFormulario = z.infer<typeof esquemaRegla>;

/** Parámetros con que arranca el formulario cuando la regla no trae el suyo. */
const PUNTOS_INICIALES = 1;
const PORCENTAJE_INICIAL = 4;

export function formularioDeRegla(regla: ReglaActualizacion): ReglaFormulario {
  return {
    tipo: regla.tipo,
    puntos: regla.tipo === "INPC_PTS" ? regla.puntos : PUNTOS_INICIALES,
    porcentajeFijo:
      regla.tipo === "VALOR_FIJO" ? regla.porcentajeFijo : PORCENTAJE_INICIAL,
    cuando: regla.cuando,
    modo: regla.modo,
  };
}

export function reglaDeFormulario(valores: ReglaFormulario): ReglaActualizacion {
  const { cuando, modo } = valores;
  switch (valores.tipo) {
    case "INPC":
      return { tipo: "INPC", cuando, modo };
    case "INPC_PTS":
      return { tipo: "INPC_PTS", puntos: valores.puntos, cuando, modo };
    case "VALOR_FIJO":
      return { tipo: "VALOR_FIJO", porcentajeFijo: valores.porcentajeFijo, cuando, modo };
  }
}

/* ----------------------------------------------------------------- Precios */

/** Precio de lista nuevo: nunca bajo el mínimo del local. */
export function esquemaPrecioLista(minimo: number) {
  return z.object({
    precio: z
      .number({ error: "Escribe el precio de lista." })
      .positive("El precio de lista debe ser mayor que cero.")
      .min(minimo, "La lista no puede quedar bajo el mínimo del local."),
  });
}

export type PrecioListaFormulario = z.infer<ReturnType<typeof esquemaPrecioLista>>;

/** Mínimo nuevo con su motivo: nunca arriba de la lista del local. */
export function esquemaPrecioMinimo(lista: number) {
  return z.object({
    minimo: z
      .number({ error: "Escribe el mínimo." })
      .positive("El mínimo debe ser mayor que cero.")
      .max(lista, "El mínimo no puede ser mayor que el precio de lista."),
    motivo: z.string().trim().min(1, "Escribe el motivo del cambio de mínimo."),
  });
}

export type PrecioMinimoFormulario = z.infer<ReturnType<typeof esquemaPrecioMinimo>>;

/* ------------------------------------------------------- Meta y rechazo */

export const esquemaMeta = z.object({
  meta: z
    .number({ error: "Escribe la meta de cumplimiento." })
    .min(
      META_CUMPLIMIENTO_MINIMA,
      `La meta va de ${META_CUMPLIMIENTO_MINIMA}% a ${META_CUMPLIMIENTO_MAXIMA}%.`,
    )
    .max(
      META_CUMPLIMIENTO_MAXIMA,
      `La meta va de ${META_CUMPLIMIENTO_MINIMA}% a ${META_CUMPLIMIENTO_MAXIMA}%.`,
    ),
});

export type MetaFormulario = z.infer<typeof esquemaMeta>;

export const esquemaRechazo = z.object({
  comentario: z.string().trim().min(1, "Escribe por qué se rechazan los cambios."),
});

export type RechazoFormulario = z.infer<typeof esquemaRechazo>;
