import { contextoDatos } from "../datos/contexto";
import { crearRepositorio } from "../datos/repositorio";

import { variablesSinReemplazar } from "./plantillas";
import type { CanalMensaje, MensajeEnviado } from "./tipos";

/** Mensajes que se conservan: los más recientes, para no llenar el almacenamiento. */
const MAXIMO_MENSAJES = 300;

const NOMBRE_CANAL: Record<CanalMensaje, string> = {
  WHATSAPP: "WhatsApp",
  CORREO: "Correo",
};

export const repoMensajes = crearRepositorio<MensajeEnviado>({
  coleccion: "nucleo.mensajes",
  etiqueta: "Mensajes enviados",
  prefijoId: "msj",
  porSucursal: true,
  maximoFilas: MAXIMO_MENSAJES,
  semilla: () => [],
  describir: (fila) =>
    `${NOMBRE_CANAL[fila.canal]} a ${fila.destinatario.nombre}: ${
      fila.estado === "ENVIADO"
        ? "enviado"
        : `fallido (${fila.motivoFalla ?? "sin motivo"})`
    }`,
});

type EntradaMensaje = Omit<
  MensajeEnviado,
  | "id"
  | "creadoEn"
  | "actualizadoEn"
  | "sucursalId"
  | "estado"
  | "motivoFalla"
  | "enviadoEn"
> & { sucursalId?: string };

/** El motivo por el que el mensaje no puede salir, o `null` si está completo. */
function motivoDeFalla(entrada: EntradaMensaje): string | null {
  if (!entrada.destinatario.contacto?.trim()) {
    return "Falta el contacto del destinatario.";
  }
  if (entrada.canal === "CORREO" && !entrada.asunto?.trim()) {
    return "El correo no tiene asunto.";
  }
  const sinReemplazar = [
    ...variablesSinReemplazar(entrada.cuerpo),
    ...variablesSinReemplazar(entrada.asunto ?? ""),
  ];
  if (sinReemplazar.length > 0) {
    return `Quedaron variables sin reemplazar: ${sinReemplazar.join(", ")}.`;
  }
  return null;
}

/**
 * Simula el envío: no sale nada de la aplicación; valida y guarda el mensaje como
 * `ENVIADO` o `FALLIDO` con su motivo. El evento de bitácora lo escribe el repositorio.
 * Quien envía desde un registro pasa la sucursal del registro; sin ella, la activa.
 */
export async function enviarMensaje(entrada: EntradaMensaje): Promise<MensajeEnviado> {
  const motivo = motivoDeFalla(entrada);
  return repoMensajes.crear({
    ...entrada,
    estado: motivo === null ? "ENVIADO" : "FALLIDO",
    ...(motivo === null ? {} : { motivoFalla: motivo }),
    enviadoEn: contextoDatos().ahora,
  });
}
