import { z } from "zod";

import { PARAMETROS_DE_TRASLADO_POR_OMISION } from "@/modulos/logistica";
import { CARGAS_SOCIALES_POR_OMISION } from "@/modulos/personal";
import { redondearCentavos } from "@/nucleo/dinero";

import { VENTA_MINIMA_POR_OMISION } from "../datos/parametros";

/*
 * Pestaña «Reglas» del tablero por sucursal (decisión 4 y paso 11 del
 * sub-plan 17 del catálogo 88): los tres umbrales con sus dueños. Un número
 * vacío se captura como `""` y se rechaza con su mensaje; las cargas
 * sociales se capturan en porcentaje y se guardan en fracción.
 */

const MENSAJE_NO_ES_NUMERO = "Escribe un número.";

/** Un número capturado: `""` es vacío y cualquier otra cosa que no sea número se rechaza. */
function numeroCapturado(mensajeVacio: string) {
  return z
    .union([z.literal(""), z.number()], { error: MENSAJE_NO_ES_NUMERO })
    .pipe(z.number({ error: mensajeVacio }));
}

export const esquemaReglas = z.object({
  ventaMinimaFuncional: numeroCapturado("Escribe la venta mínima funcional.").pipe(
    z.number().positive("La venta mínima funcional debe ser mayor a cero."),
  ),
  cargasSociales: numeroCapturado("Escribe las cargas sociales.").pipe(
    z
      .number()
      .min(0, "Las cargas sociales van de 0 % a 100 %.")
      .max(100, "Las cargas sociales van de 0 % a 100 %."),
  ),
  costoPorKm: numeroCapturado("Escribe el costo por km.").pipe(
    z.number().positive("El costo por km debe ser mayor a cero."),
  ),
});

export type ReglasFormulario = z.input<typeof esquemaReglas>;
export type ReglasValidadas = z.output<typeof esquemaReglas>;

/** 0.29 → 29: el porcentaje a dos decimales, sin el ruido de los flotantes. */
export function porcentajeDeFraccion(fraccion: number): number {
  return redondearCentavos(fraccion * 100);
}

/** 29 → 0.29: la fracción del porcentaje redondeado a dos decimales. */
export function fraccionDePorcentaje(porcentaje: number): number {
  return redondearCentavos(porcentaje) / 100;
}

/** Los valores del formulario con lo vigente de cada dueño. */
export function formularioDeReglas(vigentes: {
  ventaMinimaFuncional: number;
  cargasSociales: number;
  costoPorKm: number;
}): ReglasFormulario {
  return {
    ventaMinimaFuncional: vigentes.ventaMinimaFuncional,
    cargasSociales: porcentajeDeFraccion(vigentes.cargasSociales),
    costoPorKm: vigentes.costoPorKm,
  };
}

/** Los valores del formulario con lo de omisión de cada dueño (no guarda nada). */
export function reglasPorOmision(): ReglasFormulario {
  return formularioDeReglas({
    ventaMinimaFuncional: VENTA_MINIMA_POR_OMISION,
    cargasSociales: CARGAS_SOCIALES_POR_OMISION,
    costoPorKm: PARAMETROS_DE_TRASLADO_POR_OMISION.costoPorKm,
  });
}
