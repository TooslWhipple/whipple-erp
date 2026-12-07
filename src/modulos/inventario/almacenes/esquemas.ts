import { z } from "zod";

import type { Almacen } from "../dominio/tipos";
import { normalizarClaveAlmacen, type DatosAlmacen } from "../datos/servicios";

/**
 * Alta o edición de un almacén. La clave no se repite (el servicio lo revisa
 * en toda la empresa; aquí, contra los almacenes que se ven).
 */
export function esquemaAlmacen(almacenes: readonly Almacen[], idPropio?: string) {
  return z
    .object({
      clave: z
        .string()
        .trim()
        .min(1, "Escribe la clave del almacén.")
        .max(20, "Usa una clave de hasta 20 caracteres."),
      nombre: z
        .string()
        .trim()
        .min(1, "Escribe el nombre del almacén.")
        .max(80, "Usa un nombre de hasta 80 caracteres."),
      ubicacion: z.string().trim().max(120, "Usa una ubicación de hasta 120 caracteres."),
      proyectoId: z.string(),
    })
    .superRefine((valores, contexto) => {
      const clave = normalizarClaveAlmacen(valores.clave);
      const repetida = almacenes.some(
        (almacen) =>
          almacen.id !== idPropio && normalizarClaveAlmacen(almacen.clave) === clave,
      );
      if (repetida) {
        contexto.addIssue({
          code: "custom",
          path: ["clave"],
          message: "Ya hay un almacén con esa clave.",
        });
      }
    });
}

type EsquemaAlmacen = ReturnType<typeof esquemaAlmacen>;
export type AlmacenFormulario = z.input<EsquemaAlmacen>;
export type AlmacenValidado = z.output<EsquemaAlmacen>;

export const ALMACEN_VACIO: AlmacenFormulario = {
  clave: "",
  nombre: "",
  ubicacion: "",
  proyectoId: "",
};

export function formularioDeAlmacen(almacen: Almacen): AlmacenFormulario {
  return {
    clave: almacen.clave,
    nombre: almacen.nombre,
    ubicacion: almacen.ubicacion,
    proyectoId: almacen.proyectoId ?? "",
  };
}

export function datosDeAlmacen(valores: AlmacenValidado): DatosAlmacen {
  return {
    clave: valores.clave,
    nombre: valores.nombre,
    ubicacion: valores.ubicacion,
    proyectoId: valores.proyectoId === "" ? undefined : valores.proyectoId,
  };
}
