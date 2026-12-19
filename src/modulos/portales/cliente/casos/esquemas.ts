import { z } from "zod";

import { TIPOS_DE_CASO } from "@/modulos/inmuebles";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { EntradaDeReporte } from "../datos/servicios";
import type { InmuebleDelCliente } from "../dominio/tipos";

/** Caracteres mínimos de la descripción de un caso reportado desde el portal. */
export const MINIMO_DESCRIPCION = 10;

/** Un local del cliente sobre el que puede reportar un caso. */
export interface LocalReportable {
  localId: string;
  plazaId: string;
  nombre: string;
  lugar: string;
}

/** Los locales del cliente que admiten un reporte: los de plaza, nunca las oficinas (decisión 22). */
export function localesReportables(
  inmuebles: readonly InmuebleDelCliente[],
): LocalReportable[] {
  return inmuebles.flatMap(({ tipo, localId, plazaId, nombre, lugar }) =>
    tipo === "LOCAL" && localId && plazaId ? [{ localId, plazaId, nombre, lugar }] : [],
  );
}

/**
 * «Reportar un caso» (decisión 14): un local propio, el tipo y una descripción
 * de al menos 10 caracteres.
 */
export function esquemaReporte(locales: readonly LocalReportable[]) {
  return z.object({
    localId: z
      .string()
      .min(1, "Elige tu local.")
      .refine(
        (id) => locales.some((local) => local.localId === id),
        "Elige uno de tus locales.",
      ),
    tipo: z.enum(TIPOS_DE_CASO),
    descripcion: z
      .string()
      .trim()
      .min(
        MINIMO_DESCRIPCION,
        `Describe el caso con al menos ${MINIMO_DESCRIPCION} caracteres.`,
      )
      .max(500, "Usa hasta 500 caracteres."),
  });
}

export type ReporteFormulario = z.infer<ReturnType<typeof esquemaReporte>>;

/** El formulario vacío; con un solo local, ya elegido. */
export function reporteVacio(locales: readonly LocalReportable[]): ReporteFormulario {
  return {
    localId: locales.length === 1 ? locales[0].localId : "",
    tipo: "FALLA",
    descripcion: "",
  };
}

/** La entrada de `reportarCaso`: la plaza sale del local elegido. */
export function entradaDeReporte(
  valores: ReporteFormulario,
  locales: readonly LocalReportable[],
): EntradaDeReporte {
  const local = locales.find((candidato) => candidato.localId === valores.localId);
  if (!local) throw new ErrorDeNegocio("Elige uno de tus locales.");
  return {
    plazaId: local.plazaId,
    localId: local.localId,
    tipo: valores.tipo,
    descripcion: valores.descripcion,
  };
}
