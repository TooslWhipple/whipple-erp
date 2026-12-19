import type { TonoChip } from "@/components/shared";
import { formatCantidad } from "@/nucleo/formato";

import { diferenciaEnMinutos, sumarMinutos } from "./horario";
import type { EstadoParada, HoraDelDia, ParadaDeRuta, RutaDeReparto } from "./tipos";

/* Monitor de unidades: estado, ETA y riesgo (decisión 13). Solo rutas de reparto. */

/** Minutos de desfase que se toleran antes de marcar una ruta en riesgo. */
export const TOLERANCIA_ETA_MINUTOS = 10;

/** La regla de riesgo, escrita para mostrarla tal cual en el monitor. */
export const REGLA_DE_RIESGO = `Una unidad está en riesgo si su ruta en curso va más de ${TOLERANCIA_ETA_MINUTOS} minutos atrasada contra su horario planeado.`;

const RESUELTAS: readonly EstadoParada[] = [
  "ENTREGADA",
  "NO_ENTREGADA",
  "VISITADA",
  "OMITIDA",
];

/** La parada ya tiene resultado. */
export function paradaResuelta(parada: Pick<ParadaDeRuta, "estado">): boolean {
  return RESUELTAS.includes(parada.estado);
}

type RutaDelMonitor = Pick<
  RutaDeReparto,
  "tipo" | "estado" | "salida" | "salidaReal" | "paradas"
>;

/**
 * Minutos de atraso de la ruta: el de la última parada resuelta (su llegada
 * real menos su llegada planeada) o, si no hay ninguna, el de la salida real
 * contra la planeada. Nunca negativo. `llegadasPlaneadas` va en el orden de
 * las paradas.
 */
export function desfaseDeRuta(
  ruta: RutaDelMonitor,
  llegadasPlaneadas: readonly HoraDelDia[],
): number {
  let desfase = 0;
  let hayResuelta = false;
  ruta.paradas.forEach((parada, i) => {
    if (paradaResuelta(parada) && parada.llegadaReal && llegadasPlaneadas[i]) {
      desfase = diferenciaEnMinutos(llegadasPlaneadas[i], parada.llegadaReal);
      hayResuelta = true;
    }
  });
  if (!hayResuelta && ruta.salidaReal) {
    desfase = diferenciaEnMinutos(ruta.salida, ruta.salidaReal);
  }
  return Math.max(0, desfase);
}

/** ETA de cada parada pendiente, por id: su llegada planeada más el desfase. */
export function etaVigente(
  ruta: RutaDelMonitor,
  llegadasPlaneadas: readonly HoraDelDia[],
): Record<string, HoraDelDia> {
  const desfase = desfaseDeRuta(ruta, llegadasPlaneadas);
  const etas: Record<string, HoraDelDia> = {};
  ruta.paradas.forEach((parada, i) => {
    if (parada.estado === "PENDIENTE" && llegadasPlaneadas[i]) {
      etas[parada.id] = sumarMinutos(llegadasPlaneadas[i], desfase);
    }
  });
  return etas;
}

/** Ruta de reparto en curso con más desfase que la tolerancia. */
export function rutaEnRiesgo(
  ruta: RutaDelMonitor,
  llegadasPlaneadas: readonly HoraDelDia[],
): boolean {
  return (
    ruta.tipo === "REPARTO" &&
    ruta.estado === "EN_CURSO" &&
    desfaseDeRuta(ruta, llegadasPlaneadas) > TOLERANCIA_ETA_MINUTOS
  );
}

export type EstadoDeUnidad =
  "DISPONIBLE" | "CARGANDO" | "EN_RUTA" | "ENTREGANDO" | "REGRESANDO" | "TERMINADA";

export interface SeguimientoDeUnidad {
  texto: string;
  tono: TonoChip;
}

export interface VistaDeUnidad {
  clave: EstadoDeUnidad;
  etiqueta: string;
  tono: TonoChip;
  /** «A tiempo», «ETA HH:MM» o «Sale HH:MM»; nulo si no aplica. */
  seguimiento: SeguimientoDeUnidad | null;
  enRiesgo: boolean;
}

const TONO_ESTADO_UNIDAD: Readonly<Record<EstadoDeUnidad, TonoChip>> = {
  DISPONIBLE: "neutro",
  CARGANDO: "azul",
  EN_RUTA: "morado",
  ENTREGANDO: "morado",
  REGRESANDO: "azul",
  TERMINADA: "verde",
};

/** Estado de una unidad según su ruta de reparto de hoy (sin ruta, disponible). */
export function estadoDeUnidad(
  ruta: RutaDelMonitor | undefined,
  llegadasPlaneadas: readonly HoraDelDia[],
): VistaDeUnidad {
  const vista = (
    clave: EstadoDeUnidad,
    etiqueta: string,
    seguimiento: SeguimientoDeUnidad | null = null,
    enRiesgo = false,
  ): VistaDeUnidad => ({
    clave,
    etiqueta,
    tono: enRiesgo ? "ambar" : TONO_ESTADO_UNIDAD[clave],
    seguimiento,
    enRiesgo,
  });

  if (!ruta || ruta.tipo !== "REPARTO" || ruta.estado === "CANCELADA") {
    return vista("DISPONIBLE", "Disponible");
  }
  if (ruta.estado === "PROGRAMADA") {
    return vista("CARGANDO", `Cargando en patio · Sale ${ruta.salida}`, {
      texto: `Sale ${ruta.salida}`,
      tono: "azul",
    });
  }
  if (ruta.estado === "COMPLETADA" || ruta.estado === "INCOMPLETA") {
    return vista("TERMINADA", "Ruta terminada");
  }

  const enRiesgo = rutaEnRiesgo(ruta, llegadasPlaneadas);
  const etas = etaVigente(ruta, llegadasPlaneadas);
  const siguiente = ruta.paradas.find((p) => p.estado === "PENDIENTE");
  const seguimiento: SeguimientoDeUnidad = !enRiesgo
    ? { texto: "A tiempo", tono: "verde" }
    : siguiente && etas[siguiente.id]
      ? { texto: `ETA ${etas[siguiente.id]}`, tono: "ambar" }
      : { texto: `${desfaseDeRuta(ruta, llegadasPlaneadas)} min tarde`, tono: "ambar" };

  if (ruta.paradas.some((p) => p.estado === "EN_CURSO")) {
    return vista("ENTREGANDO", "Entregando", seguimiento, enRiesgo);
  }
  const pendientes = ruta.paradas.filter((p) => p.estado === "PENDIENTE").length;
  if (pendientes > 0) {
    return vista(
      "EN_RUTA",
      `En ruta · ${formatCantidad(pendientes, "entrega", "entregas")}`,
      seguimiento,
      enRiesgo,
    );
  }
  return vista("REGRESANDO", "Regresando a base", seguimiento, enRiesgo);
}

export interface ResumenDelDia {
  /** Rutas de reparto programadas o en curso. */
  enOperacion: number;
  /** Paradas de reparto que no están en una ruta cancelada. */
  entregas: number;
  /** De ellas, las ya entregadas. */
  entregadas: number;
  /** Ids de las rutas en riesgo. */
  enRiesgo: string[];
}

/** Resumen del monitor: ignora las rutas que no son de reparto. */
export function resumenDelDia<R extends RutaDelMonitor & { id: string }>(
  rutas: readonly R[],
  llegadasDe: (ruta: R) => readonly HoraDelDia[],
): ResumenDelDia {
  const reparto = rutas.filter((r) => r.tipo === "REPARTO" && r.estado !== "CANCELADA");
  return {
    enOperacion: reparto.filter(
      (r) => r.estado === "PROGRAMADA" || r.estado === "EN_CURSO",
    ).length,
    entregas: reparto.reduce((s, r) => s + r.paradas.length, 0),
    entregadas: reparto.reduce(
      (s, r) => s + r.paradas.filter((p) => p.estado === "ENTREGADA").length,
      0,
    ),
    enRiesgo: reparto.filter((r) => rutaEnRiesgo(r, llegadasDe(r))).map((r) => r.id),
  };
}
