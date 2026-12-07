import { z } from "zod";

import { esHexValido } from "@/nucleo/tema/color";

/** Tamaño máximo del logo: 200 KB. */
export const TAMANO_MAXIMO_LOGO = 200 * 1024;

/** Tipos de imagen aceptados para el logo. */
export const TIPOS_LOGO = ["image/png", "image/jpeg", "image/svg+xml"] as const;

const MENSAJE_TIPO_LOGO = "El logo debe ser una imagen PNG, JPG o SVG.";
const MENSAJE_TAMANO_LOGO = "El logo pasa de 200 KB. Usa una imagen más ligera.";

/** Bytes que ocupa el contenido de una URL de datos (base64 o texto). */
export function bytesDeUrlDeDatos(url: string): number {
  const coma = url.indexOf(",");
  if (coma < 0) {
    return url.length;
  }
  const cabecera = url.slice(0, coma);
  const contenido = url.slice(coma + 1);
  if (cabecera.endsWith(";base64")) {
    const relleno = contenido.endsWith("==") ? 2 : contenido.endsWith("=") ? 1 : 0;
    return Math.floor((contenido.length * 3) / 4) - relleno;
  }
  return new TextEncoder().encode(decodeURIComponent(contenido)).length;
}

/** Revisa un archivo antes de leerlo: tipo y tamaño. Devuelve el mensaje de error o `undefined`. */
export function errorDeArchivoLogo(archivo: {
  type: string;
  size: number;
}): string | undefined {
  if (!(TIPOS_LOGO as readonly string[]).includes(archivo.type)) {
    return MENSAJE_TIPO_LOGO;
  }
  if (archivo.size > TAMANO_MAXIMO_LOGO) {
    return MENSAJE_TAMANO_LOGO;
  }
  return undefined;
}

export const esquemaMarca = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la empresa.")
    .max(60, "Usa un nombre de hasta 60 caracteres."),
  lema: z.string().trim().max(80, "Usa un lema de hasta 80 caracteres."),
  colorPrimario: z
    .string()
    .trim()
    .refine(esHexValido, "Escribe el color en formato hexadecimal, por ejemplo #2f5bea."),
  logo: z
    .string()
    .regex(/^data:image\/(png|jpeg|svg\+xml)[;,]/, MENSAJE_TIPO_LOGO)
    .refine((logo) => bytesDeUrlDeDatos(logo) <= TAMANO_MAXIMO_LOGO, MENSAJE_TAMANO_LOGO)
    .optional(),
});

export type MarcaFormulario = z.infer<typeof esquemaMarca>;
