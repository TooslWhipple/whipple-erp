import { haceCuanto } from "@/nucleo/formato";
import type { MensajeEnviado } from "@/nucleo/mensajeria";
import type { IdModulo, ManifiestoModulo } from "@/nucleo/modulos/tipos";
import type { MomentoISO } from "@/nucleo/tipos";

/*
 * «Notificaciones automáticas» (decisión 13 del sub-plan 17 del catálogo 88):
 * los mensajes que el sistema ya envía, agrupados por el módulo de origen.
 * Quien llama pasa los de la sucursal activa (`repoMensajes.listar`). Diseño
 * propio, por validar con Allan.
 */

/** Caracteres del cuerpo que se muestran cuando el mensaje no tiene asunto. */
const LARGO_DEL_RESUMEN = 80;

export interface NotificacionPorModulo {
  modulo: IdModulo;
  nombre: string;
  /** El asunto del mensaje más reciente o el principio de su cuerpo. */
  resumen: string;
  cuantos: number;
  antiguedad: string;
  /** El último mensaje falló. */
  fallo: boolean;
}

function resumenDe(mensaje: Pick<MensajeEnviado, "asunto" | "cuerpo">): string {
  if (mensaje.asunto?.trim()) return mensaje.asunto;
  const cuerpo = mensaje.cuerpo.replace(/\s+/g, " ").trim();
  return cuerpo.length > LARGO_DEL_RESUMEN
    ? `${cuerpo.slice(0, LARGO_DEL_RESUMEN)}…`
    : cuerpo;
}

/** El más reciente primero; a la par, por id para que el orden sea estable. */
function masReciente(a: MensajeEnviado, b: MensajeEnviado): number {
  return b.enviadoEn.localeCompare(a.enviadoEn) || b.id.localeCompare(a.id);
}

/**
 * Una fila por módulo de origen con los mensajes automáticos: el más
 * reciente, cuántos van, su antigüedad y si falló. Del más reciente al más
 * antiguo; un módulo sin manifiesto usa su id como nombre.
 */
export function notificacionesPorModulo(
  mensajes: readonly MensajeEnviado[],
  modulos: readonly Pick<ManifiestoModulo, "id" | "nombre">[],
  ahora: MomentoISO,
): NotificacionPorModulo[] {
  const porModulo = new Map<IdModulo, MensajeEnviado[]>();
  for (const mensaje of mensajes) {
    if (!mensaje.automatico) continue;
    const modulo = mensaje.origen.modulo;
    porModulo.set(modulo, [...(porModulo.get(modulo) ?? []), mensaje]);
  }
  return [...porModulo.entries()]
    .map(([modulo, delModulo]) => ({
      modulo,
      ultimo: [...delModulo].sort(masReciente)[0],
      cuantos: delModulo.length,
    }))
    .sort((a, b) => masReciente(a.ultimo, b.ultimo))
    .map(({ modulo, ultimo, cuantos }) => ({
      modulo,
      nombre: modulos.find((m) => m.id === modulo)?.nombre ?? modulo,
      resumen: resumenDe(ultimo),
      cuantos,
      antiguedad: haceCuanto(ultimo.enviadoEn, ahora),
      fallo: ultimo.estado === "FALLIDO",
    }));
}
