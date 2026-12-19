import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaCascos } from "../datos/servicios-abasto";
import { TIPOS_DE_CASCO } from "../dominio/cascos";

/** Movimiento de cascos: cliente, tipo, sentido, cantidad entera, fecha no futura y referencia. */
export function esquemaMovimientoCascos(hoy: FechaISO) {
  return z.object({
    clienteId: z.string().min(1, "Elige el cliente."),
    tipo: z.enum(TIPOS_DE_CASCO),
    sentido: z.enum(["SALIDA", "ENTRADA"]),
    cantidad: z
      .number({ error: "Escribe la cantidad." })
      .refine((cantidad) => Number.isInteger(cantidad) && cantidad > 0, {
        message: "La cantidad debe ser un número entero mayor que cero.",
      }),
    fecha: z
      .string()
      .min(1, "Elige la fecha.")
      .refine((fecha) => fecha <= hoy, {
        message: "La fecha no puede ser posterior a hoy.",
      }),
    referencia: z
      .string()
      .trim()
      .min(1, "Escribe la referencia: pedido, nota o ticket.")
      .max(60, "Hasta 60 caracteres."),
  });
}

export type MovimientoCascosFormulario = z.infer<
  ReturnType<typeof esquemaMovimientoCascos>
>;

export function movimientoCascosVacio(hoy: FechaISO): MovimientoCascosFormulario {
  return {
    clienteId: "",
    tipo: "TIPO_42",
    sentido: "SALIDA",
    cantidad: Number.NaN,
    fecha: hoy,
    referencia: "",
  };
}

export function entradaDeCascos(valores: MovimientoCascosFormulario): EntradaCascos {
  return { ...valores };
}
