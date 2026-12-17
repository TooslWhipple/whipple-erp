import { z } from "zod";

import { PRIORIDADES_DE_CASO, TIPOS_DE_CASO } from "../dominio/casos";
import type { CanalDeCaso } from "../dominio/tipos";
import type { EntradaDeCaso } from "../datos/servicios-casos";

/** Canales del alta interna: el del portal lo pone el portal del cliente (12b). */
export const CANALES_INTERNOS: readonly Exclude<CanalDeCaso, "PORTAL">[] = [
  "TELEFONO",
  "CORREO",
  "WHATSAPP",
  "PRESENCIAL",
];

/** El alta de un caso: plaza, local opcional, locatario, tipo, canal, prioridad y descripción. */
export const esquemaCaso = z
  .object({
    plazaId: z.string().min(1, "Elige la plaza."),
    /** Vacío: el caso es de la plaza, no de un local. */
    localId: z.string(),
    clienteId: z.string().min(1, "Elige el locatario."),
    tipo: z.enum(TIPOS_DE_CASO),
    canal: z.enum(CANALES_INTERNOS),
    prioridad: z.enum(PRIORIDADES_DE_CASO),
    descripcion: z
      .string()
      .trim()
      .min(1, "Describe el caso.")
      .max(500, "Usa hasta 500 caracteres."),
    /** Vacío: sin cuenta. Solo una aclaración de factura la lleva. */
    cuentaId: z.string(),
  })
  .superRefine((valores, contexto) => {
    if (valores.cuentaId && valores.tipo !== "ACLARACION_FACTURA") {
      contexto.addIssue({
        code: "custom",
        path: ["cuentaId"],
        message: "Solo una aclaración de factura se liga a una cuenta.",
      });
    }
  });

export type CasoFormulario = z.infer<typeof esquemaCaso>;

export const CASO_VACIO: CasoFormulario = {
  plazaId: "",
  localId: "",
  clienteId: "",
  tipo: "FALLA",
  canal: "TELEFONO",
  prioridad: "MEDIA",
  descripcion: "",
  cuentaId: "",
};

/** La entrada de `abrirCaso`; la cuenta solo viaja en una aclaración de factura. */
export function entradaDeCaso(valores: CasoFormulario): EntradaDeCaso {
  return {
    clienteId: valores.clienteId,
    plazaId: valores.plazaId,
    ...(valores.localId ? { localId: valores.localId } : {}),
    tipo: valores.tipo,
    canal: valores.canal,
    prioridad: valores.prioridad,
    descripcion: valores.descripcion,
    ...(valores.cuentaId && valores.tipo === "ACLARACION_FACTURA"
      ? { cuentaId: valores.cuentaId }
      : {}),
  };
}

/** Responder al locatario. */
export const esquemaRespuesta = z.object({
  texto: z
    .string()
    .trim()
    .min(1, "Escribe la respuesta al locatario.")
    .max(500, "Usa hasta 500 caracteres."),
});

export type RespuestaFormulario = z.infer<typeof esquemaRespuesta>;
