import { z } from "zod";

import {
  DESTINOS_ERP,
  ENTIDADES_SINCRONIZABLES,
  errorDeConfiguracion,
  errorDePeriodo,
} from "./dominio/exportacion";

/*
 * Los formularios de la pantalla. La regla vive en el dominio
 * (`errorDeConfiguracion`, `errorDePeriodo`); el esquema solo ubica cada
 * motivo en su campo.
 */

export const esquemaConfiguracion = z
  .object({
    destino: z.enum(DESTINOS_ERP, {
      error: "Elige el ERP al que se manda la información.",
    }),
    entidadesActivas: z.array(z.enum(ENTIDADES_SINCRONIZABLES)),
    automatica: z.boolean(),
  })
  .superRefine((valores, contexto) => {
    const motivo = errorDeConfiguracion(valores);
    if (motivo) {
      contexto.addIssue({ code: "custom", path: ["entidadesActivas"], message: motivo });
    }
  });

export const esquemaSincronizar = z
  .object({
    entidad: z.enum(ENTIDADES_SINCRONIZABLES),
    periodo: z.string().optional(),
  })
  .superRefine((valores, contexto) => {
    const motivo = errorDePeriodo(valores.entidad, valores.periodo);
    if (motivo) {
      contexto.addIssue({ code: "custom", path: ["periodo"], message: motivo });
    }
  });
