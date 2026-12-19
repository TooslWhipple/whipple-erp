import type { TonoChip } from "@/components/shared";
import type { EtapaDePedido } from "@/modulos/compras";

import type { EstadoDeEmbarque } from "./tipos";

/*
 * Ciclo de un embarque (decisión 2): solo avanza al siguiente estado, de uno
 * en uno y sin retroceso; `CERRADO` es el final.
 */

/** En el orden del ciclo, el de la barra de avance de la captura. */
export const ESTADOS_DE_EMBARQUE: readonly EstadoDeEmbarque[] = [
  "FABRICACION",
  "PUERTO_ORIGEN",
  "EN_TRANSITO",
  "EN_ADUANA",
  "TERRESTRE",
  "ENTREGADO",
  "CERRADO",
];

export const ETIQUETA_ESTADO_EMBARQUE: Record<EstadoDeEmbarque, string> = {
  FABRICACION: "Fabricación",
  PUERTO_ORIGEN: "Puerto origen",
  EN_TRANSITO: "En tránsito",
  EN_ADUANA: "En aduana",
  TERRESTRE: "Terrestre",
  ENTREGADO: "Entregado",
  CERRADO: "Cerrado",
};

export const TONO_ESTADO_EMBARQUE: Record<EstadoDeEmbarque, TonoChip> = {
  FABRICACION: "azul",
  PUERTO_ORIGEN: "azul",
  EN_TRANSITO: "azul",
  EN_ADUANA: "ambar",
  TERRESTRE: "azul",
  ENTREGADO: "verde",
  CERRADO: "neutro",
};

/** Lo que dice la bitácora al entrar a cada estado. */
export const TEXTO_AL_ENTRAR: Record<EstadoDeEmbarque, string> = {
  FABRICACION: "Embarque registrado: el proveedor fabrica la mercancía.",
  PUERTO_ORIGEN: "La carga llegó al puerto de origen.",
  EN_TRANSITO: "El buque zarpó con la carga.",
  EN_ADUANA: "Arribó a puerto: inicia el despacho aduanal.",
  TERRESTRE: "Salió de la aduana en transporte terrestre.",
  ENTREGADO: "Entregado en el almacén.",
  CERRADO: "Embarque cerrado.",
};

/** El estado que sigue en el ciclo; `undefined` en `CERRADO`. */
export function siguienteEstado(estado: EstadoDeEmbarque): EstadoDeEmbarque | undefined {
  return ESTADOS_DE_EMBARQUE[ESTADOS_DE_EMBARQUE.indexOf(estado) + 1];
}

/** Solo es válido pasar al estado inmediato siguiente. */
export function transicionValida(
  desde: EstadoDeEmbarque,
  hacia: EstadoDeEmbarque,
): boolean {
  return siguienteEstado(desde) === hacia;
}

/** Activo = sigue en camino: todos menos entregado y cerrado. */
export function esActivo(estado: EstadoDeEmbarque): boolean {
  return estado !== "ENTREGADO" && estado !== "CERRADO";
}

/** Puntos de la barra de la captura (decisión 13). */
export const TOTAL_PUNTOS_DE_AVANCE = 13;

/** Puntos encendidos en cada estado, deducidos de los ejemplos de la captura. */
export const PUNTOS_DE_AVANCE: Record<EstadoDeEmbarque, number> = {
  FABRICACION: 2,
  PUERTO_ORIGEN: 4,
  EN_TRANSITO: 8,
  EN_ADUANA: 10,
  TERRESTRE: 12,
  ENTREGADO: 13,
  CERRADO: 13,
};

/** Avance del embarque como fracción de los trece puntos. */
export function avanceDe(estado: EstadoDeEmbarque): number {
  return PUNTOS_DE_AVANCE[estado] / TOTAL_PUNTOS_DE_AVANCE;
}

/** Los estados que avisan al seguimiento del pedido de Compras (decisión 6), y con qué etapa. */
export const ETAPA_DE_PEDIDO_POR_ESTADO: Partial<
  Record<EstadoDeEmbarque, EtapaDePedido>
> = {
  EN_ADUANA: "ADUANA",
  ENTREGADO: "ENTREGADO",
};

/** Prefijo del folio de un embarque (SHP-2026-0001). */
export const PREFIJO_FOLIO_EMBARQUE = "SHP";
