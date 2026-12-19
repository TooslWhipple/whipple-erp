import { z } from "zod";

import { esquemaNumeroCapturado } from "../comun/numeros";
import type { EntradaPromocion } from "../datos/servicios-promociones";
import {
  errorDeDescuentoDePromocion,
  errorDeNombreDePromocion,
  errorDeVigenciaDePromocion,
  ORIGENES_DE_PROMOCION,
  TIPOS_DE_PROMOCION,
  type Promocion,
} from "../dominio/promociones";

/*
 * Formulario de una promoción (sub-plan 13 del catálogo 88). Las reglas son
 * las del dominio; el esquema solo las ubica en su campo. Un fin vacío es
 * «sin fecha fin».
 */

export const esquemaPromocion = z
  .object({
    nombre: z.string().max(120, "Usa un nombre de hasta 120 caracteres."),
    descuento: esquemaNumeroCapturado,
    tipo: z.enum(TIPOS_DE_PROMOCION),
    origen: z.enum(ORIGENES_DE_PROMOCION),
    inicio: z.string().min(1, "Elige el inicio."),
    fin: z.string(),
    departamentos: z.array(z.string()),
    sucursales: z.array(z.string()),
  })
  .superRefine((valores, ctx) => {
    const errorNombre = errorDeNombreDePromocion(valores.nombre);
    if (errorNombre)
      ctx.addIssue({ code: "custom", path: ["nombre"], message: errorNombre });
    const errorDescuento = errorDeDescuentoDePromocion(valores.descuento);
    if (errorDescuento) {
      ctx.addIssue({ code: "custom", path: ["descuento"], message: errorDescuento });
    }
    const errorVigencia = errorDeVigenciaDePromocion(
      valores.inicio,
      valores.fin || undefined,
    );
    if (errorVigencia)
      ctx.addIssue({ code: "custom", path: ["fin"], message: errorVigencia });
  });

export type PromocionFormulario = z.infer<typeof esquemaPromocion>;

export function promocionVacia(hoy: string): PromocionFormulario {
  return {
    nombre: "",
    descuento: Number.NaN,
    tipo: "TODOS",
    origen: "CAMPANA",
    inicio: hoy,
    fin: "",
    departamentos: [],
    sucursales: [],
  };
}

export function formularioDePromocion(promocion: Promocion): PromocionFormulario {
  return {
    nombre: promocion.nombre,
    descuento: promocion.descuento,
    tipo: promocion.tipo,
    origen: promocion.origen,
    inicio: promocion.inicio,
    fin: promocion.fin ?? "",
    departamentos: [...promocion.departamentos],
    sucursales: [...promocion.sucursales],
  };
}

export function entradaDePromocion(valores: PromocionFormulario): EntradaPromocion {
  return {
    nombre: valores.nombre.trim(),
    descuento: valores.descuento,
    tipo: valores.tipo,
    origen: valores.origen,
    inicio: valores.inicio,
    ...(valores.fin ? { fin: valores.fin } : {}),
    departamentos: [...valores.departamentos],
    sucursales: [...valores.sucursales],
  };
}
