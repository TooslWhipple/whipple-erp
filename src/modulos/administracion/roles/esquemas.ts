import { z } from "zod";

export const esquemaRol = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre del rol.")
    .max(60, "Usa un nombre de hasta 60 caracteres."),
  descripcion: z.string().trim().max(160, "Usa una descripción de hasta 160 caracteres."),
  alcance: z.enum(["SUCURSAL", "GLOBAL"]),
  rutaInicial: z.string(),
  permisos: z.array(z.string()),
});

export type RolFormulario = z.infer<typeof esquemaRol>;

/** Datos del alta de un rol: nace sin permisos y sin pantalla de inicio. */
export const esquemaRolNuevo = esquemaRol.pick({
  nombre: true,
  descripcion: true,
  alcance: true,
});

export type RolNuevoFormulario = z.infer<typeof esquemaRolNuevo>;
