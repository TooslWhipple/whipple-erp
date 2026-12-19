import type { TonoChip } from "@/components/shared";
import { renderPlantilla, type MensajeEnviado } from "@/nucleo/mensajeria";

import { paradaResuelta } from "../../dominio/monitor";
import type { HoraDelDia, ParadaDeRuta } from "../../dominio/tipos";

/*
 * Aviso al cliente por WhatsApp en tres momentos del pedido (decisión 5 del
 * sub-plan 11b, captura p23-2): surtiendo, salió y entregado. Es una
 * simulación: el mensaje queda en `repoMensajes` y nada sale de la aplicación.
 * Los textos son diseño propio, por validar con Allan.
 */

export type MomentoDeAviso = "SURTIENDO" | "SALIO" | "ENTREGADO";

export const MOMENTOS_DE_AVISO: readonly MomentoDeAviso[] = [
  "SURTIENDO",
  "SALIO",
  "ENTREGADO",
];

export const ETIQUETA_MOMENTO_DE_AVISO: Readonly<Record<MomentoDeAviso, string>> = {
  SURTIENDO: "Surtiendo",
  SALIO: "Salió a entrega",
  ENTREGADO: "Entregado",
};

/** Variables que admiten las plantillas. */
export type VariableDeAviso =
  "cliente" | "pedido" | "unidad" | "eta" | "liga" | "factura";

export const PLANTILLAS_DE_AVISO: Readonly<Record<MomentoDeAviso, string>> = {
  SURTIENDO:
    "Hola {{cliente}}, recibimos tu pedido {{pedido}} y ya lo estamos surtiendo. Te avisamos cuando salga a entrega.",
  SALIO:
    "Hola {{cliente}}, tu pedido {{pedido}} ya salió en la unidad {{unidad}}. Llega aproximadamente a las {{eta}}. Sigue tu entrega aquí: {{liga}}",
  ENTREGADO:
    "Hola {{cliente}}, tu pedido {{pedido}} fue entregado y firmado. Tu factura {{factura}} y tu estado de cuenta ya están disponibles: {{liga}}",
};

/** El aviso de entregado cuando no hay factura (sin Ventas o si falló al emitirse). */
export const PLANTILLA_ENTREGADO_SIN_FACTURA =
  "Hola {{cliente}}, tu pedido {{pedido}} fue entregado y firmado. Tu factura llegará por separado.";

/** Liga simulada del seguimiento: en la demo abre el detalle de la parada en el ERP. */
export function urlDeSeguimiento(rutaId: string, paradaId: string): string {
  const parametros = new URLSearchParams({ ruta: rutaId, parada: paradaId });
  return `/logistica/seguimiento?${parametros.toString()}`;
}

/** Id del origen del mensaje: liga cada aviso con su parada y su momento. */
export function idDeOrigenDeAviso(
  rutaId: string,
  paradaId: string,
  momento: MomentoDeAviso,
): string {
  return `${rutaId}:${paradaId}:${momento}`;
}

/**
 * Las paradas que reciben el aviso de ese momento: las que llevan pedido y,
 * para surtiendo y salió, siguen sin resolverse; para entregado, las entregadas.
 */
export function paradasPorAvisar<P extends Pick<ParadaDeRuta, "pedidoId" | "estado">>(
  ruta: { paradas: readonly P[] },
  momento: MomentoDeAviso,
): P[] {
  return ruta.paradas.filter(
    (p) =>
      p.pedidoId !== undefined &&
      (momento === "ENTREGADO" ? p.estado === "ENTREGADA" : !paradaResuelta(p)),
  );
}

export interface DatosDeAviso {
  cliente?: string;
  pedido?: string;
  unidad?: string;
  eta?: HoraDelDia;
  liga?: string;
  factura?: string;
}

/**
 * El cuerpo del aviso ya reemplazado. Lo que falte queda como `{{variable}}`
 * y se lista en `faltantes` (con ello el mensaje queda fallido al enviarse).
 */
export function armarAviso(
  momento: MomentoDeAviso,
  datos: DatosDeAviso,
): { texto: string; faltantes: string[] } {
  const plantilla =
    momento === "ENTREGADO" && !datos.factura
      ? PLANTILLA_ENTREGADO_SIN_FACTURA
      : PLANTILLAS_DE_AVISO[momento];
  const valores: Record<string, string> = {};
  for (const [nombre, valor] of Object.entries(datos)) {
    if (typeof valor === "string" && valor.trim()) valores[nombre] = valor;
  }
  return renderPlantilla(plantilla, valores);
}

export type EstadoDeAvisoAlCliente = "ENVIADO" | "FALLIDO" | "PENDIENTE";

export const ETIQUETA_ESTADO_DE_AVISO_AL_CLIENTE: Readonly<
  Record<EstadoDeAvisoAlCliente, string>
> = {
  ENVIADO: "Enviado",
  FALLIDO: "Fallido",
  PENDIENTE: "Pendiente",
};

export const TONO_ESTADO_DE_AVISO_AL_CLIENTE: Readonly<
  Record<EstadoDeAvisoAlCliente, TonoChip>
> = {
  ENVIADO: "verde",
  FALLIDO: "rojo",
  PENDIENTE: "neutro",
};

type MensajeDeAviso = Pick<MensajeEnviado, "origen" | "estado" | "enviadoEn" | "id">;

/** Los mensajes de un aviso de esa parada y momento, del más antiguo al más reciente. */
export function mensajesDeAviso<M extends MensajeDeAviso>(
  mensajes: readonly M[],
  rutaId: string,
  paradaId: string,
  momento: MomentoDeAviso,
): M[] {
  const origen = idDeOrigenDeAviso(rutaId, paradaId, momento);
  return mensajes
    .filter((m) => m.origen.modulo === "logistica" && m.origen.id === origen)
    .sort((a, b) => a.enviadoEn.localeCompare(b.enviadoEn) || a.id.localeCompare(b.id));
}

/** El mensaje más reciente de ese aviso, si lo hay. */
export function ultimoAviso<M extends MensajeDeAviso>(
  mensajes: readonly M[],
  rutaId: string,
  paradaId: string,
  momento: MomentoDeAviso,
): M | undefined {
  return mensajesDeAviso(mensajes, rutaId, paradaId, momento).at(-1);
}

/** Enviado o fallido según el mensaje más reciente de ese aviso; sin ninguno, pendiente. */
export function estadoDeAviso(
  mensajes: readonly MensajeDeAviso[],
  rutaId: string,
  paradaId: string,
  momento: MomentoDeAviso,
): EstadoDeAvisoAlCliente {
  return ultimoAviso(mensajes, rutaId, paradaId, momento)?.estado ?? "PENDIENTE";
}
