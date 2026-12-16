import { z } from "zod";

/** Rechazar una autorización exige explicar por qué. */
export const esquemaRechazo = z.object({
  comentario: z.string().trim().min(1, "Escribe el motivo del rechazo."),
});

export type RechazoFormulario = z.infer<typeof esquemaRechazo>;

export const RECHAZO_VACIO: RechazoFormulario = { comentario: "" };
