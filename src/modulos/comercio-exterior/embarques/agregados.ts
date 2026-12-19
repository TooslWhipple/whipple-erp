import { formatCantidad, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ResultadoDeAvance } from "../datos/servicios";
import { ETIQUETA_REGLA_DE_EMBARQUE, alertaDeEmbarque } from "../dominio/embarques";
import { ETIQUETA_ESTADO_EMBARQUE } from "../dominio/estados";
import type { Embarque } from "../dominio/tipos";

/* Presentación de la pantalla de embarques: textos y filas de la tabla. */

/** "Guangzhou → Manzanillo". */
export function textoDeRuta(
  embarque: Pick<Embarque, "puertoOrigen" | "puertoDestino">,
): string {
  return `${embarque.puertoOrigen} → ${embarque.puertoDestino}`;
}

/** Qué alerta tiene el embarque, en una frase; `undefined` si no tiene. */
export function textoDeAlerta(
  embarque: Pick<Embarque, "estado" | "eta" | "estadoDesde">,
  hoy: FechaISO,
): string | undefined {
  const alerta = alertaDeEmbarque(embarque, hoy);
  return alerta
    ? `${ETIQUETA_REGLA_DE_EMBARQUE[alerta.regla]}. ${alerta.detalle}`
    : undefined;
}

export interface FilaEmbarque {
  embarque: Embarque;
  ruta: string;
  /** El primer contenedor: el que se ve bajo la referencia. */
  contenedor: string;
  booking: string;
  alerta: string | undefined;
}

/** Una fila por embarque, de la referencia más reciente a la más antigua. */
export function filasDeEmbarques(
  embarques: readonly Embarque[],
  hoy: FechaISO,
): FilaEmbarque[] {
  return [...embarques]
    .sort((a, b) => b.referencia.localeCompare(a.referencia))
    .map((embarque) => ({
      embarque,
      ruta: textoDeRuta(embarque),
      contenedor: embarque.contenedores[0]?.numero ?? "",
      booking: embarque.booking,
      alerta: textoDeAlerta(embarque, hoy),
    }));
}

/** "8 de 36 embarques". */
export function contadorDeEmbarques(visibles: number, total: number): string {
  return `${formatNumero(visibles)} de ${formatCantidad(total, "embarque", "embarques")}`;
}

/** Lo que se dice al avanzar un embarque, con el resultado del aviso al pedido si lo hubo. */
export function mensajeDeAvance({ embarque, aviso }: ResultadoDeAvance): string {
  const paso = `${embarque.referencia} pasó a «${ETIQUETA_ESTADO_EMBARQUE[embarque.estado]}».`;
  if (!aviso) return paso;
  return aviso.avisado
    ? `${paso} Se avisó al seguimiento del pedido de su orden de compra.`
    : `${paso} No se avisó al seguimiento del pedido: ${aviso.motivo}`;
}
