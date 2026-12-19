import { z } from "zod";

import type { IdPlantilla, ReglaDeCobranza } from "../dominio/cobranza";
import type { EntradaRegla } from "../datos/servicios-cobranza-automatica";

const PLANTILLAS: readonly [IdPlantilla, ...IdPlantilla[]] = [
  "RECORDATORIO_SEMANA",
  "RECORDATORIO_PAGO",
  "RECORDATORIO_WHATSAPP",
  "INVITACION_PAGO",
];

/** Regla de cobranza: «Si [campo] es [operador] N días enviar [plantilla]». */
export const esquemaRegla = z.object({
  campo: z.enum(["DIAS_PARA_VENCER", "DIAS_VENCIDA"]),
  operador: z.enum(["MAYOR", "MAYOR_O_IGUAL", "IGUAL", "MENOR", "MENOR_O_IGUAL"]),
  dias: z
    .number({ error: "Escribe los días." })
    .int("Los días son enteros.")
    .min(0, "Los días no pueden ser negativos.")
    .max(365, "Usa hasta 365 días."),
  plantilla: z.enum(PLANTILLAS, { error: "Elige la plantilla." }),
  canal: z.enum(["WHATSAPP", "CORREO"]),
  incluirLiga: z.boolean(),
  activa: z.boolean(),
});

export type ReglaFormulario = z.input<typeof esquemaRegla>;

export function reglaVacia(): ReglaFormulario {
  return {
    campo: "DIAS_VENCIDA",
    operador: "MAYOR",
    dias: 7,
    plantilla: "RECORDATORIO_PAGO",
    canal: "WHATSAPP",
    incluirLiga: false,
    activa: true,
  };
}

export function formularioDeRegla(regla: ReglaDeCobranza): ReglaFormulario {
  return {
    campo: regla.campo,
    operador: regla.operador,
    dias: regla.dias,
    plantilla: regla.plantilla,
    canal: regla.canal,
    incluirLiga: regla.incluirLiga,
    activa: regla.activa,
  };
}

export function entradaDeRegla(
  valores: ReglaFormulario,
  id: string | undefined,
): EntradaRegla {
  return { ...valores, ...(id ? { id } : {}) };
}
