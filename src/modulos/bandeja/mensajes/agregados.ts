import type { TonoChip } from "@/components/shared";
import type { CanalMensaje, MensajeEnviado } from "@/nucleo/mensajeria";

export const CANALES: readonly CanalMensaje[] = ["WHATSAPP", "CORREO"];

export const ETIQUETA_CANAL: Readonly<Record<CanalMensaje, string>> = {
  WHATSAPP: "WhatsApp",
  CORREO: "Correo",
};

export const ETIQUETA_ESTADO_MENSAJE: Readonly<Record<MensajeEnviado["estado"], string>> =
  {
    ENVIADO: "Enviado",
    FALLIDO: "Fallido",
  };

export const TONO_ESTADO_MENSAJE: Readonly<Record<MensajeEnviado["estado"], TonoChip>> = {
  ENVIADO: "verde",
  FALLIDO: "rojo",
};

export type FiltroCanal = CanalMensaje | "TODOS";
export type FiltroEstadoMensaje = MensajeEnviado["estado"] | "TODOS";

export interface IndicadoresCanal {
  enviados: number;
  fallidos: number;
}

/** Enviados y fallidos de cada canal, siempre los dos canales. */
export function indicadoresPorCanal(
  mensajes: readonly Pick<MensajeEnviado, "canal" | "estado">[],
): Record<CanalMensaje, IndicadoresCanal> {
  const indicadores: Record<CanalMensaje, IndicadoresCanal> = {
    WHATSAPP: { enviados: 0, fallidos: 0 },
    CORREO: { enviados: 0, fallidos: 0 },
  };
  for (const mensaje of mensajes) {
    if (mensaje.estado === "ENVIADO") {
      indicadores[mensaje.canal].enviados += 1;
    } else {
      indicadores[mensaje.canal].fallidos += 1;
    }
  }
  return indicadores;
}

/** Mensajes del canal y estado elegidos, del más reciente al más antiguo. */
export function filtrarMensajes(
  mensajes: readonly MensajeEnviado[],
  canal: FiltroCanal,
  estado: FiltroEstadoMensaje,
): MensajeEnviado[] {
  return mensajes
    .filter(
      (mensaje) =>
        (canal === "TODOS" || mensaje.canal === canal) &&
        (estado === "TODOS" || mensaje.estado === estado),
    )
    .sort((a, b) => b.enviadoEn.localeCompare(a.enviadoEn) || b.id.localeCompare(a.id));
}
