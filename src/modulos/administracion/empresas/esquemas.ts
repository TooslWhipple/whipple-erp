import { z } from "zod";

import { esRfcValido } from "@/nucleo/rfc";

export const esquemaEmpresa = z.object({
  razonSocial: z
    .string()
    .trim()
    .min(1, "Escribe la razón social.")
    .max(120, "Usa una razón social de hasta 120 caracteres."),
  rfc: z
    .string()
    .trim()
    .min(1, "Escribe el RFC.")
    .refine(esRfcValido, "Escribe un RFC válido, por ejemplo CDE200115AB3."),
  regimenFiscal: z
    .string()
    .trim()
    .min(1, "Escribe el régimen fiscal.")
    .max(120, "Usa un régimen de hasta 120 caracteres."),
  codigoPostal: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "Escribe un código postal de 5 dígitos."),
});

export type EmpresaFormulario = z.infer<typeof esquemaEmpresa>;

export const esquemaSucursal = z.object({
  codigo: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,6}$/, "Usa de 2 a 6 letras o números, sin espacios."),
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la sucursal.")
    .max(80, "Usa un nombre de hasta 80 caracteres."),
  ciudad: z
    .string()
    .trim()
    .min(1, "Escribe la ciudad.")
    .max(80, "Usa una ciudad de hasta 80 caracteres."),
  empresaId: z.string().min(1, "Elige la empresa."),
});

export type SucursalFormulario = z.infer<typeof esquemaSucursal>;
