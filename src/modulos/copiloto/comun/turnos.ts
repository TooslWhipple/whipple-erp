import {
  emparejar,
  sinDato,
  temasDe,
  type Intencion,
  type RespuestaDelCopiloto,
} from "../dominio/motor";

/*
 * Lógica de la conversación (decisión 52): los turnos viven en memoria y una
 * pregunta libre prueba primero lo propio del copiloto y luego su catálogo.
 */

export interface Turno {
  /** Posición en la conversación, desde 1. */
  id: number;
  pregunta: string;
  respuesta: RespuestaDelCopiloto;
}

export function agregarTurno(
  turnos: readonly Turno[],
  pregunta: string,
  respuesta: RespuestaDelCopiloto,
): Turno[] {
  return [...turnos, { id: turnos.length + 1, pregunta, respuesta }];
}

/**
 * La respuesta a una pregunta escrita: `responderLibre` si la contesta (p. ej.
 * un cliente por su nombre), si no la intención que empareja y, sin ninguna,
 * los temas en los que sí puede ayudar.
 */
export function respuestaA<C>(
  pregunta: string,
  intenciones: readonly Intencion<C>[],
  contexto: C,
  responderLibre?: (pregunta: string, contexto: C) => RespuestaDelCopiloto | undefined,
): RespuestaDelCopiloto {
  return (
    responderLibre?.(pregunta, contexto) ??
    emparejar(pregunta, intenciones)?.responder(contexto) ??
    sinDato(
      "Prueba con otra pregunta",
      `No entendí la pregunta. Puedo ayudarte con: ${temasDe(intenciones).join(", ")}.`,
    )
  );
}
