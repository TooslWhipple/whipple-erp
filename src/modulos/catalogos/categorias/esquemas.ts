import { z } from "zod";

import { normalizarBusqueda } from "@/nucleo/formato";
import type { DatosNuevos } from "@/nucleo/tipos";

import { CLASIFICACIONES_GASTO } from "../dominio/reglas";
import type { Categoria } from "../dominio/tipos";

/**
 * Alta o edición de una categoría. Una de egreso exige su clasificación (la que
 * alimenta el presupuesto de un proyecto); una de ingreso la descarta. El
 * nombre no se repite dentro del mismo tipo.
 */
export function esquemaCategoria(categorias: readonly Categoria[], idPropio?: string) {
  return z
    .object({
      nombre: z
        .string()
        .trim()
        .min(1, "Escribe el nombre de la categoría.")
        .max(80, "Usa un nombre de hasta 80 caracteres."),
      tipo: z.enum(["INGRESO", "EGRESO"]),
      clasificacion: z.enum(CLASIFICACIONES_GASTO).nullable(),
    })
    .superRefine((valores, contexto) => {
      if (valores.tipo === "EGRESO" && valores.clasificacion === null) {
        contexto.addIssue({
          code: "custom",
          path: ["clasificacion"],
          message: "Elige la clasificación del gasto.",
        });
      }
      const nombre = normalizarBusqueda(valores.nombre);
      const repetida = categorias.some(
        (categoria) =>
          categoria.id !== idPropio &&
          categoria.tipo === valores.tipo &&
          normalizarBusqueda(categoria.nombre) === nombre,
      );
      if (repetida) {
        contexto.addIssue({
          code: "custom",
          path: ["nombre"],
          message: `Ya hay una categoría de ${valores.tipo === "INGRESO" ? "ingreso" : "egreso"} con ese nombre.`,
        });
      }
    })
    .transform((valores) => ({
      nombre: valores.nombre,
      tipo: valores.tipo,
      clasificacion:
        valores.tipo === "EGRESO" ? (valores.clasificacion ?? undefined) : undefined,
    }));
}

type EsquemaCategoria = ReturnType<typeof esquemaCategoria>;
export type CategoriaFormulario = z.input<EsquemaCategoria>;
export type CategoriaValidada = z.output<EsquemaCategoria>;

export const CATEGORIA_VACIA: CategoriaFormulario = {
  nombre: "",
  tipo: "EGRESO",
  clasificacion: null,
};

/** Valores del formulario para editar una categoría existente. */
export function formularioDeCategoria(categoria: Categoria): CategoriaFormulario {
  return {
    nombre: categoria.nombre,
    tipo: categoria.tipo,
    clasificacion: categoria.clasificacion ?? null,
  };
}

/** Datos de la categoría a partir del formulario validado. */
export function datosDeCategoria(
  valores: CategoriaValidada,
): Omit<DatosNuevos<Categoria>, "activa"> {
  return {
    nombre: valores.nombre,
    tipo: valores.tipo,
    clasificacion: valores.clasificacion,
  };
}
