import { diasEntre, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Ciclo de recompra de un cliente (decisión 4 del sub-plan 08 del catálogo 88,
 * deducida de la captura p18-3; diseño propio, por validar con Allan): el
 * promedio de días entre compras consecutivas, sin repetir día. La próxima
 * compra es la última más el ciclo.
 */

/** A esta distancia de la próxima compra (o menos) el cliente está «en ventana». */
export const DIAS_AVISO_RECOMPRA = 15;

/** Pasados estos días de la próxima compra, la recompra está atrasada. */
export const DIAS_GRACIA_RECOMPRA = 15;

export type EstadoDeRecompra = "EN_CICLO" | "EN_VENTANA" | "ATRASADA";

export interface CicloDeRecompra {
  compras: number;
  cicloDias: number;
  ultimaCompra: FechaISO;
  proximaCompra: FechaISO;
  /** Negativos si la próxima compra ya pasó. */
  diasRestantes: number;
  /** Días desde la última compra entre el ciclo, de 0 a 1. */
  avance: number;
  estado: EstadoDeRecompra;
}

export const ETIQUETA_ESTADO_RECOMPRA: Record<EstadoDeRecompra, string> = {
  EN_CICLO: "En ciclo",
  EN_VENTANA: "En ventana",
  ATRASADA: "Atrasada",
};

/** El ciclo de recompra; `null` con menos de dos compras en días distintos. */
export function cicloDeRecompra(
  fechasDeCompra: readonly FechaISO[],
  hoy: FechaISO,
): CicloDeRecompra | null {
  const fechas = [...new Set(fechasDeCompra.filter((fecha) => fecha <= hoy))].sort();
  if (fechas.length < 2) {
    return null;
  }
  const primera = fechas[0];
  const ultimaCompra = fechas[fechas.length - 1];
  const cicloDias = Math.max(
    1,
    Math.round(diasEntre(primera, ultimaCompra) / (fechas.length - 1)),
  );
  const proximaCompra = sumarDias(ultimaCompra, cicloDias);
  const diasRestantes = diasEntre(hoy, proximaCompra);
  const transcurridos = diasEntre(ultimaCompra, hoy);
  const estado: EstadoDeRecompra =
    diasRestantes < -DIAS_GRACIA_RECOMPRA
      ? "ATRASADA"
      : diasRestantes <= DIAS_AVISO_RECOMPRA
        ? "EN_VENTANA"
        : "EN_CICLO";
  return {
    compras: fechas.length,
    cicloDias,
    ultimaCompra,
    proximaCompra,
    diasRestantes,
    avance: Math.min(1, Math.max(0, transcurridos / cicloDias)),
    estado,
  };
}
