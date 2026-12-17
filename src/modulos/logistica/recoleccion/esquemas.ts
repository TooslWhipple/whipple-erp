import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaDeServicio } from "./datos/servicios";
import { IDS_DE_RESIDUO } from "./dominio/residuos";
import type { PartidaDeResiduo, ServicioDeRecoleccion } from "./dominio/tipos";

/* Capturas de la pantalla de recolección (paso 12). */

const MAXIMO_TEXTO = 300;

/** Programar un servicio. */
export const esquemaServicio = z.object({
  clienteId: z.string().min(1, "Elige al cliente generador."),
  fecha: z.iso.date("Elige la fecha del servicio."),
  tiposDeResiduo: z
    .array(z.enum(IDS_DE_RESIDUO))
    .min(1, "Elige al menos un tipo de residuo."),
  notas: z.string().trim().max(MAXIMO_TEXTO, `Hasta ${MAXIMO_TEXTO} caracteres.`),
});

export type ServicioFormulario = z.input<typeof esquemaServicio>;

export function formularioDeServicio(
  clienteId: string,
  hoy: FechaISO,
): ServicioFormulario {
  return { clienteId, fecha: hoy, tiposDeResiduo: [], notas: "" };
}

export function entradaDeServicio(valores: ServicioFormulario): EntradaDeServicio {
  return {
    clienteId: valores.clienteId,
    fecha: valores.fecha,
    tiposDeResiduo: valores.tiposDeResiduo,
    ...(valores.notas ? { notas: valores.notas } : {}),
  };
}

/**
 * Registrar la recolección: un campo de kilos por cada tipo programado, en
 * número mayor o igual que cero, y al menos uno mayor que cero (la misma regla
 * que `registrarRecoleccion`).
 */
export const esquemaRecoleccion = z.object({
  kilos: z
    .array(
      z.object({
        tipo: z.enum(IDS_DE_RESIDUO),
        kg: z
          .number({ error: "Escribe los kilos en número." })
          .min(0, "Los kilos no pueden ser negativos."),
      }),
    )
    .refine((kilos) => kilos.some((k) => k.kg > 0), {
      error: "Captura los kilos de al menos un tipo de residuo.",
    }),
});

export type RecoleccionFormulario = z.input<typeof esquemaRecoleccion>;

/** Solo se piden los tipos programados del servicio, todos en cero. */
export function formularioDeRecoleccion(
  servicio: Pick<ServicioDeRecoleccion, "tiposDeResiduo">,
): RecoleccionFormulario {
  return { kilos: servicio.tiposDeResiduo.map((tipo) => ({ tipo, kg: 0 })) };
}

export function partidasDeFormulario(valores: RecoleccionFormulario): PartidaDeResiduo[] {
  return valores.kilos.map((k) => ({ tipo: k.tipo, kg: k.kg }));
}

/** Cancelar un servicio: motivo obligatorio. */
export const esquemaCancelacion = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, "Escribe el motivo de la cancelación.")
    .max(MAXIMO_TEXTO, `Hasta ${MAXIMO_TEXTO} caracteres.`),
});

export type CancelacionFormulario = z.input<typeof esquemaCancelacion>;
