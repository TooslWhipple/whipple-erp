import { z } from "zod";

import {
  MOTIVOS_DE_NO_ENTREGA,
  validarEncuesta,
  validarMotivoDeNoEntrega,
} from "../dominio/entrega";

/*
 * Formularios de la app de reparto: firma, encuesta y no entrega. Las reglas
 * de la encuesta y del motivo son las del dominio; aquí solo se conectan con
 * el formulario y su campo.
 */

/** Firma simulada: el nombre de quien recibe. */
export const esquemaFirma = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de quien recibe.")
    .max(120, "Usa un nombre de hasta 120 caracteres."),
});

export type FirmaFormulario = z.infer<typeof esquemaFirma>;

export const FIRMA_VACIA: FirmaFormulario = { nombre: "" };

export const esquemaEncuesta = z
  .object({
    calificacion: z.number({ error: "Elige una calificación." }),
    comentario: z.string(),
  })
  .superRefine((valores, contexto) => {
    const deCalificacion = validarEncuesta({ calificacion: valores.calificacion });
    if (!deCalificacion.valido) {
      contexto.addIssue({
        code: "custom",
        path: ["calificacion"],
        message: deCalificacion.motivo,
      });
      return;
    }
    const completa = validarEncuesta(valores);
    if (!completa.valido) {
      contexto.addIssue({
        code: "custom",
        path: ["comentario"],
        message: completa.motivo,
      });
    }
  });

export type EncuestaFormulario = z.infer<typeof esquemaEncuesta>;

export const ENCUESTA_VACIA: EncuestaFormulario = {
  calificacion: Number.NaN,
  comentario: "",
};

export const esquemaNoEntrega = z
  .object({
    clave: z.enum(MOTIVOS_DE_NO_ENTREGA, { error: "Elige un motivo." }),
    detalle: z.string(),
  })
  .superRefine((valores, contexto) => {
    const validacion = validarMotivoDeNoEntrega(valores);
    if (!validacion.valido) {
      contexto.addIssue({
        code: "custom",
        path: valores.clave === "OTRO" ? ["detalle"] : ["clave"],
        message: validacion.motivo,
      });
    }
  });

export type NoEntregaFormulario = z.infer<typeof esquemaNoEntrega>;

export const NO_ENTREGA_VACIA: NoEntregaFormulario = {
  clave: "CLIENTE_AUSENTE",
  detalle: "",
};
