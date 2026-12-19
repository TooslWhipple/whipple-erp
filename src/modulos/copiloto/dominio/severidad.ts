import type { TonoChip } from "@/components/shared";

/*
 * La escala de severidad de las reglas del copiloto: la comparten las anomalías
 * de CFDI y los insights de satisfacción. La de `bandeja` mide otra cosa (qué
 * tan urgente es una tarea).
 */

export type Severidad = "ALTA" | "MEDIA" | "BAJA";

/** De la más grave a la más leve: el orden en que se listan. */
export const SEVERIDADES: readonly Severidad[] = ["ALTA", "MEDIA", "BAJA"];

export const ETIQUETA_SEVERIDAD_DEL_COPILOTO: Readonly<Record<Severidad, string>> = {
  ALTA: "Alta",
  MEDIA: "Media",
  BAJA: "Baja",
};

export const TONO_SEVERIDAD_DEL_COPILOTO: Readonly<Record<Severidad, TonoChip>> = {
  ALTA: "rojo",
  MEDIA: "ambar",
  BAJA: "azul",
};
