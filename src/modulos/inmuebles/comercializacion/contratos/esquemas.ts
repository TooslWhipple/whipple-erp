import { z } from "zod";

import type { ContratoRenta } from "@/modulos/inmuebles";

import { campoPlazo, campoRenta } from "../cotizaciones/esquemas";
import { mesesDeContrato } from "../dominio/contratos";

/** Lo que se edita de una renovación en borrador (decisión 12). */
export const esquemaRenovacion = z.object({
  rentaMensual: campoRenta,
  plazoMeses: campoPlazo,
});

export type RenovacionFormulario = z.infer<typeof esquemaRenovacion>;

export function formularioDeRenovacion(renovacion: ContratoRenta): RenovacionFormulario {
  return {
    rentaMensual: renovacion.rentaMensual,
    plazoMeses: mesesDeContrato(renovacion),
  };
}
