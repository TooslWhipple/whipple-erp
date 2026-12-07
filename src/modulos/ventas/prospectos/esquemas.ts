import { z } from "zod";

import { esRfcValido } from "@/nucleo/rfc";
import type { FechaISO } from "@/nucleo/tipos";

import { ORIGENES_PROSPECTO, TIPOS_ACTIVIDAD } from "../dominio/prospectos";
import type { OrigenProspecto, Prospecto, TipoActividad } from "../dominio/tipos";
import type { EntradaProspecto } from "../datos/servicios";

/** Texto opcional: vacío se guarda como ausente. */
export function opcional(texto: string): string | undefined {
  return texto === "" ? undefined : texto;
}

export const esquemaProspecto = z.object({
  empresa: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la empresa.")
    .max(120, "Usa un nombre de hasta 120 caracteres."),
  contacto: z
    .string()
    .trim()
    .min(1, "Escribe con quién tratas en la empresa.")
    .max(80, "Usa un nombre de hasta 80 caracteres."),
  telefono: z.string().trim().max(30, "Usa un teléfono de hasta 30 caracteres."),
  correo: z
    .string()
    .trim()
    .pipe(
      z.union([
        z.literal(""),
        z.email("Escribe un correo válido, por ejemplo nombre@empresa.com."),
      ]),
    ),
  origen: z.enum(ORIGENES_PROSPECTO as [OrigenProspecto, ...OrigenProspecto[]], {
    error: "Elige de dónde llegó el prospecto.",
  }),
  valorEstimado: z
    .number({ error: "Escribe el valor estimado; puede ser 0." })
    .min(0, "El valor estimado no puede ser negativo."),
  vendedorId: z.string().min(1, "Elige el vendedor."),
});

export type ProspectoFormulario = z.infer<typeof esquemaProspecto>;

export function prospectoVacio(vendedorId: string): ProspectoFormulario {
  return {
    empresa: "",
    contacto: "",
    telefono: "",
    correo: "",
    origen: "REFERIDO",
    valorEstimado: 0,
    vendedorId,
  };
}

export function formularioDeProspecto(prospecto: Prospecto): ProspectoFormulario {
  return {
    empresa: prospecto.empresa,
    contacto: prospecto.contacto,
    telefono: prospecto.telefono ?? "",
    correo: prospecto.correo ?? "",
    origen: prospecto.origen,
    valorEstimado: prospecto.valorEstimado,
    vendedorId: prospecto.vendedorId,
  };
}

export function datosDeProspecto(valores: ProspectoFormulario): EntradaProspecto {
  return {
    ...valores,
    telefono: opcional(valores.telefono),
    correo: opcional(valores.correo),
  };
}

/** Registrar un contacto: la fecha no puede ser futura. */
export function esquemaContacto(hoy: FechaISO) {
  return z.object({
    fecha: z
      .string()
      .min(1, "Elige la fecha del contacto.")
      .refine((fecha) => fecha <= hoy, "La fecha del contacto no puede ser futura."),
    tipo: z.enum(TIPOS_ACTIVIDAD as [TipoActividad, ...TipoActividad[]], {
      error: "Elige el tipo de contacto.",
    }),
    nota: z
      .string()
      .trim()
      .min(1, "Escribe qué se habló.")
      .max(500, "Usa una nota de hasta 500 caracteres."),
  });
}

export type ContactoFormulario = z.infer<ReturnType<typeof esquemaContacto>>;

/** Ganar: si se crea el cliente, el RFC es obligatorio y válido (decisión 6). */
export const esquemaGanar = z
  .object({
    crearCliente: z.boolean(),
    rfc: z.string().trim(),
    diasCredito: z
      .number({ error: "Escribe los días de crédito; 0 es de contado." })
      .int("Usa días completos, sin decimales.")
      .min(0, "Los días de crédito van de 0 a 180.")
      .max(180, "Los días de crédito van de 0 a 180."),
  })
  .superRefine((valores, contexto) => {
    if (!valores.crearCliente) {
      return;
    }
    if (valores.rfc === "") {
      contexto.addIssue({ code: "custom", path: ["rfc"], message: "Escribe el RFC." });
    } else if (!esRfcValido(valores.rfc)) {
      contexto.addIssue({
        code: "custom",
        path: ["rfc"],
        message:
          "El RFC no tiene un formato válido: 3 o 4 letras, la fecha AAMMDD y la homoclave.",
      });
    }
  });

export type GanarFormulario = z.infer<typeof esquemaGanar>;
