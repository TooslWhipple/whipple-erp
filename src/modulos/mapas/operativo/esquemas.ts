import { z } from "zod";

/** Ubicar una obra: el proyecto sin ubicación y su zona; el punto se elige después en el mapa. */
export const esquemaUbicar = z.object({
  proyectoId: z.string().min(1, "Elige el proyecto que vas a ubicar."),
  zona: z.string().trim().min(1, "Escribe la zona de la obra."),
});

export type UbicarFormulario = z.infer<typeof esquemaUbicar>;

export const UBICAR_VACIO: UbicarFormulario = { proyectoId: "", zona: "" };
