import type { TonoChip } from "@/components/shared";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { diasEntre } from "@/nucleo/fechas";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import { pedidoAbierto } from "./pedidos";
import type { OrdenCompra } from "./tipos";

/*
 * Recepción con documentos (captura `p25-1` adaptada a mercancía, decisiones
 * 12 y 13 del sub-plan 10b): la hora de llegada de una orden y las fotos de su
 * guía y sus permisos, ligadas por `ordenId`. Confirmar la llegada no recibe la
 * mercancía: eso se hace en Recepción de mercancía.
 */

export type EstadoDeLlegada = "EN_RUTA" | "LLEGO" | "CONFIRMADA";

export const ETIQUETA_ESTADO_LLEGADA: Record<EstadoDeLlegada, string> = {
  EN_RUTA: "En ruta",
  LLEGO: "Llegó",
  CONFIRMADA: "Confirmada",
};

/** Verde para «Llegó · hora», ámbar para «En ruta». */
export const TONO_ESTADO_LLEGADA: Record<EstadoDeLlegada, TonoChip> = {
  EN_RUTA: "ambar",
  LLEGO: "verde",
  CONFIRMADA: "azul",
};

export type DocumentoDeLlegada = "GUIA" | "PERMISOS";

/** La llegada de una orden con sus documentos. */
export interface LlegadaDeOrden extends EntidadDeSucursal {
  ordenId: string;
  llegoEn: MomentoISO;
  registradaPor: string;
  fotosGuia: ArchivoAdjunto[];
  fotosPermisos: ArchivoAdjunto[];
  permisosNoAplican: boolean;
  confirmadaEn?: MomentoISO;
  confirmadaPor?: string;
}

/** Una llegada sin foto de guía da alerta y cuenta en el scorecard desde este día (decisión 13). */
export const DIAS_GUIA_SIN_FOTO = 1;

/** Los cuatro pasos del asistente (decisión 12). */
export const PASOS_DE_LLEGADA: readonly { numero: 1 | 2 | 3 | 4; etiqueta: string }[] = [
  { numero: 1, etiqueta: "Orden y llegada" },
  { numero: 2, etiqueta: "Foto de la guía" },
  { numero: 3, etiqueta: "Permisos" },
  { numero: 4, etiqueta: "Confirmar" },
];

/** Sin llegada, la orden va en ruta; con ella, llegó o ya se confirmó. */
export function estadoDeLlegada(
  llegada: Pick<LlegadaDeOrden, "confirmadaEn"> | undefined,
): EstadoDeLlegada {
  if (!llegada) return "EN_RUTA";
  return llegada.confirmadaEn ? "CONFIRMADA" : "LLEGO";
}

/** Una orden abierta con su llegada, si la tiene. */
export interface OrdenPorLlegar {
  orden: OrdenCompra;
  llegada?: LlegadaDeOrden;
  estado: EstadoDeLlegada;
}

/** Las órdenes abiertas, con su estado de llegada, en el orden en que llegan. */
export function ordenesPendientesDeLlegar(
  ordenes: readonly OrdenCompra[],
  llegadas: readonly LlegadaDeOrden[],
): OrdenPorLlegar[] {
  return ordenes.filter(pedidoAbierto).map((orden) => {
    const llegada = llegadas.find((l) => l.ordenId === orden.id);
    return { orden, ...(llegada ? { llegada } : {}), estado: estadoDeLlegada(llegada) };
  });
}

function permisosResueltos(
  llegada: Pick<LlegadaDeOrden, "fotosPermisos" | "permisosNoAplican">,
): boolean {
  return llegada.permisosNoAplican || llegada.fotosPermisos.length > 0;
}

/** El paso del asistente que falta: 1 sin llegada, 2 sin guía, 3 sin permisos, 4 listo. */
export function pasoActual(
  llegada:
    Pick<LlegadaDeOrden, "fotosGuia" | "fotosPermisos" | "permisosNoAplican"> | undefined,
): 1 | 2 | 3 | 4 {
  if (!llegada) return 1;
  if (llegada.fotosGuia.length === 0) return 2;
  if (!permisosResueltos(llegada)) return 3;
  return 4;
}

/** Se confirma con la llegada marcada, al menos una foto de guía y permisos o «no aplican». */
export function puedeConfirmar(
  llegada:
    | Pick<
        LlegadaDeOrden,
        "fotosGuia" | "fotosPermisos" | "permisosNoAplican" | "confirmadaEn"
      >
    | undefined,
): boolean {
  return (
    llegada !== undefined &&
    !llegada.confirmadaEn &&
    llegada.fotosGuia.length > 0 &&
    permisosResueltos(llegada)
  );
}

/** Llegadas sin confirmar y sin foto de guía que llevan `dias` días o más. */
export function llegadasSinGuia<T extends LlegadaDeOrden>(
  llegadas: readonly T[],
  hoy: FechaISO,
  dias: number,
): T[] {
  return llegadas.filter(
    (l) =>
      estadoDeLlegada(l) === "LLEGO" &&
      l.fotosGuia.length === 0 &&
      diasEntre(l.llegoEn.slice(0, 10), hoy) >= dias,
  );
}

/** «Llegó · 17:40» o «En ruta». */
export function textoDeLlegada(
  llegada: Pick<LlegadaDeOrden, "llegoEn"> | undefined,
): string {
  return llegada
    ? `Llegó · ${llegada.llegoEn.slice(11, 16)}`
    : ETIQUETA_ESTADO_LLEGADA.EN_RUTA;
}
