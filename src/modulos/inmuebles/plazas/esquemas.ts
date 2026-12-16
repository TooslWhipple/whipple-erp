import { z } from "zod";

import type { CambiosLocal } from "../datos/servicios";
import { GIROS } from "../dominio/ocupacion";
import type { Local } from "../dominio/tipos";

/** Valor del selector de giro cuando el local no tiene giro. */
export const SIN_GIRO = "";

/** Lo que se edita de un local con `inmuebles.plazas.editar` (decisión 7). */
export const esquemaEditarLocal = z.object({
  areaM2: z
    .number({ error: "Escribe el área en m²." })
    .positive("El área debe ser mayor que cero."),
  rentaPlaneada: z
    .number({ error: "Escribe la renta planeada." })
    .positive("La renta planeada debe ser mayor que cero."),
  ancla: z.boolean(),
  giro: z.enum([SIN_GIRO, ...GIROS]),
  nombreComercial: z
    .string()
    .trim()
    .max(80, "El nombre comercial admite hasta 80 caracteres."),
});

export type EditarLocalFormulario = z.infer<typeof esquemaEditarLocal>;

export function formularioDeLocal(local: Local): EditarLocalFormulario {
  return {
    areaM2: local.areaM2,
    rentaPlaneada: local.rentaPlaneada,
    ancla: local.ancla ?? false,
    giro: local.giro ?? SIN_GIRO,
    nombreComercial: local.nombreComercial ?? "",
  };
}

export function cambiosDeFormulario(valores: EditarLocalFormulario): CambiosLocal {
  return {
    areaM2: valores.areaM2,
    rentaPlaneada: valores.rentaPlaneada,
    ancla: valores.ancla,
    giro: valores.giro === SIN_GIRO ? undefined : valores.giro,
    nombreComercial: valores.nombreComercial || undefined,
  };
}
