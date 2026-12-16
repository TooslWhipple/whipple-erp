import { z } from "zod";

import { campoFecha } from "../comun/esquemas";

/**
 * Nueva hoja: cuenta, tipo, origen y, en mercancía, el artículo y su valor.
 *
 * El valor del artículo solo tiene control en una hoja de mercancía; en una de
 * saldo queda sin capturar (`undefined`). Por eso es opcional en la base y la
 * exigencia vive en el refinamiento por tipo.
 */
export const esquemaHoja = z
  .object({
    tipo: z.enum(["MERCANCIA", "SALDO"]),
    origen: z.enum(["COBRANZA", "ATENCION_AL_CLIENTE"]),
    cuentaId: z.string().min(1, "Elige la cuenta vencida."),
    concepto: z.string().trim().max(120, "Usa hasta 120 caracteres."),
    monto: z.number().optional(),
  })
  .refine((valores) => valores.tipo === "SALDO" || valores.concepto !== "", {
    message: "Escribe el artículo que se va a recoger.",
    path: ["concepto"],
  })
  .refine(
    (valores) =>
      valores.tipo === "SALDO" ||
      (valores.monto !== undefined &&
        Number.isFinite(valores.monto) &&
        valores.monto > 0),
    { message: "Escribe el valor del artículo.", path: ["monto"] },
  );

export type HojaFormulario = z.input<typeof esquemaHoja>;

export function hojaVacia(): HojaFormulario {
  return {
    tipo: "SALDO",
    origen: "COBRANZA",
    cuentaId: "",
    concepto: "",
    monto: undefined,
  };
}

/** Programar: fecha y responsable. */
export const esquemaProgramar = z.object({
  fecha: campoFecha("Elige la fecha."),
  responsable: z.string().trim().min(1, "Escribe quién hará la recuperación.").max(80),
});

export type ProgramarFormulario = z.input<typeof esquemaProgramar>;

/** Recuperar mercancía: la condición en que se recibió. */
export const esquemaCondicion = z.object({
  condicion: z.enum(["BUEN_ESTADO", "DANADA", "NO_FUNCIONA"], {
    error: "Indica en qué condición se recibió.",
  }),
});

export type CondicionFormulario = z.input<typeof esquemaCondicion>;

/** Cancelar: el motivo es obligatorio. */
export const esquemaCancelar = z.object({
  motivo: z.string().trim().min(1, "Escribe el motivo de la cancelación.").max(300),
});

export type CancelarFormulario = z.input<typeof esquemaCancelar>;
