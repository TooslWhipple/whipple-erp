import { z } from "zod";

export const esquemaUsuario = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre completo.")
    .max(80, "Usa un nombre de hasta 80 caracteres."),
  correo: z
    .string()
    .trim()
    .min(1, "Escribe el correo.")
    .pipe(z.email("Escribe un correo válido, por ejemplo nombre@empresa.com.")),
  cargo: z.string().trim().max(60, "Usa un cargo de hasta 60 caracteres."),
  rolId: z.string().min(1, "Elige el rol."),
  sucursalId: z.string().min(1, "Elige la sucursal."),
  esVendedor: z.boolean(),
});

export type UsuarioFormulario = z.infer<typeof esquemaUsuario>;
