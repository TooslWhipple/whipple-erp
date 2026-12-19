import type { TonoChip } from "@/components/shared";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { PORTALES_SIMULADOS } from "../dominio/escaneo";
import {
  DIAS_DE_ALERTA_DE_CIERRE,
  decisionesDelMes,
  diasParaCerrar,
  estadoVisible,
  nivelDeEncaje,
  type DecisionDeLicitacion,
  type EscaneoDeLicitaciones,
  type EstadoVisibleDeLicitacion,
  type LicitacionDeVenta,
  type NivelDeEncaje,
} from "../dominio/licitaciones-de-venta";

/*
 * Lo que la pantalla de licitaciones de venta deriva de sus datos (sub-plan
 * 13b del catálogo 88): textos, tonos, filtros y tarjetas.
 */

/** Frase literal de la captura: la disponibilidad se confirma fuera de la sugerencia. */
export const FRASE_DE_DISPONIBILIDAD =
  "Se confirma contra Inventario y Talleres antes de comprometer fechas.";

export const TONO_NIVEL_DE_ENCAJE: Record<NivelDeEncaje, TonoChip> = {
  ALTO: "verde",
  MEDIO: "ambar",
  BAJO: "rojo",
};

/** Clase del número de encaje: el color de su nivel, con tokens. */
export const TEXTO_NIVEL_DE_ENCAJE: Record<NivelDeEncaje, string> = {
  ALTO: "text-exito",
  MEDIO: "text-atencion",
  BAJO: "text-peligro",
};

export function tonoDeEncaje(encaje: number): TonoChip {
  return TONO_NIVEL_DE_ENCAJE[nivelDeEncaje(encaje)];
}

/** «N decisiones registradas este mes», con el singular para una. */
export function textoDeDecisionesDelMes(decisiones: number): string {
  return `${formatCantidad(decisiones, "decisión registrada", "decisiones registradas")} este mes`;
}

/** La frase del bloque de escaneo diario, o la de que aún no se escanea hoy. */
export function fraseDelEscaneo(escaneoDeHoy: EscaneoDeLicitaciones | undefined): string {
  if (!escaneoDeHoy) return "Aún no se escanea hoy.";
  return `Hoy 6:00 se revisaron ${formatCantidad(PORTALES_SIMULADOS.length, "portal", "portales")} · ${formatCantidad(
    escaneoDeHoy.nuevas,
    "licitación nueva con posible encaje",
    "licitaciones nuevas con posible encaje",
  )}`;
}

export type FiltroDeLicitaciones = "TODAS" | "POR_VALIDAR" | "VALIDADA" | "DESCARTADA";

export const FILTROS_DE_LICITACIONES: readonly {
  id: FiltroDeLicitaciones;
  etiqueta: string;
}[] = [
  { id: "POR_VALIDAR", etiqueta: "Por validar" },
  { id: "VALIDADA", etiqueta: "Validadas" },
  { id: "DESCARTADA", etiqueta: "Descartadas" },
  { id: "TODAS", etiqueta: "Todas" },
];

/**
 * ¿La licitación entra en el filtro? «Por validar» deja fuera las que
 * cerraron sin decidir: ya no se pueden validar, y solo salen en «Todas».
 */
export function pasaFiltro(
  estado: EstadoVisibleDeLicitacion,
  filtro: FiltroDeLicitaciones,
): boolean {
  return filtro === "TODAS" || estado === filtro;
}

/** Conteo de cada filtro con el estado visible a `hoy`. */
export function conteoPorFiltro(
  licitaciones: readonly LicitacionDeVenta[],
  hoy: FechaISO,
): Record<FiltroDeLicitaciones, number> {
  const conteo: Record<FiltroDeLicitaciones, number> = {
    TODAS: 0,
    POR_VALIDAR: 0,
    VALIDADA: 0,
    DESCARTADA: 0,
  };
  for (const licitacion of licitaciones) {
    const estado = estadoVisible(licitacion, hoy);
    for (const filtro of FILTROS_DE_LICITACIONES) {
      if (pasaFiltro(estado, filtro.id)) conteo[filtro.id] += 1;
    }
  }
  return conteo;
}

/** Licitaciones validadas o descartadas en el mes de `hoy`: los ajustes no cuentan como decididas. */
export function decididasDelMes(
  decisiones: readonly DecisionDeLicitacion[],
  hoy: FechaISO,
): number {
  return decisionesDelMes(
    decisiones.filter((d) => d.accion !== "AJUSTAR"),
    hoy,
  );
}

/** Por validar que cierran en los próximos 7 días (hoy incluido): lo que urge decidir. */
export function porCerrarEnLaSemana(
  licitaciones: readonly LicitacionDeVenta[],
  hoy: FechaISO,
): number {
  return licitaciones.filter((l) => {
    const dias = diasParaCerrar(l, hoy);
    return estadoVisible(l, hoy) === "POR_VALIDAR" && dias <= DIAS_DE_ALERTA_DE_CIERRE;
  }).length;
}
