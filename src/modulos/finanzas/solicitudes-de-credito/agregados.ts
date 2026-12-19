import { sumar } from "@/nucleo/dinero";
import { normalizarBusqueda } from "@/nucleo/formato";

import type { EstadoSolicitud, SolicitudDeCredito } from "../dominio/solicitudes-credito";

/*
 * Solicitudes de crédito (captura p09-1): pestañas por estado, búsqueda por
 * nombre o folio e indicadores. Los borradores solo salen en «Todas».
 */

export type PestanaSolicitudes = "TODAS" | "PENDIENTES" | "ACEPTADAS" | "RECHAZADAS";

export const PESTANAS_SOLICITUDES: readonly PestanaSolicitudes[] = [
  "TODAS",
  "PENDIENTES",
  "ACEPTADAS",
  "RECHAZADAS",
];

export const ETIQUETA_PESTANA_SOLICITUDES: Record<PestanaSolicitudes, string> = {
  TODAS: "Todas",
  PENDIENTES: "Pendientes",
  ACEPTADAS: "Aceptadas",
  RECHAZADAS: "Rechazadas",
};

const ESTADO_DE_PESTANA: Record<Exclude<PestanaSolicitudes, "TODAS">, EstadoSolicitud> = {
  PENDIENTES: "PENDIENTE",
  ACEPTADAS: "ACEPTADA",
  RECHAZADAS: "RECHAZADA",
};

function enPestana(solicitud: SolicitudDeCredito, pestana: PestanaSolicitudes): boolean {
  return pestana === "TODAS" || solicitud.estado === ESTADO_DE_PESTANA[pestana];
}

function coincide(solicitud: SolicitudDeCredito, busqueda: string): boolean {
  const buscado = normalizarBusqueda(busqueda);
  return (
    buscado === "" ||
    normalizarBusqueda(solicitud.nombre).includes(buscado) ||
    normalizarBusqueda(solicitud.folio).includes(buscado)
  );
}

/** Las de la pestaña que coinciden con la búsqueda, la más reciente primero. */
export function filtrarSolicitudes(
  solicitudes: readonly SolicitudDeCredito[],
  pestana: PestanaSolicitudes,
  busqueda: string,
): SolicitudDeCredito[] {
  return solicitudes
    .filter((solicitud) => enPestana(solicitud, pestana) && coincide(solicitud, busqueda))
    .sort(
      (a, b) => b.creadoEn.localeCompare(a.creadoEn) || b.folio.localeCompare(a.folio),
    );
}

/** Cuántas caen en cada pestaña con la búsqueda actual. */
export function conteoPorPestanaSolicitud(
  solicitudes: readonly SolicitudDeCredito[],
  busqueda: string,
): Record<PestanaSolicitudes, number> {
  const contar = (pestana: PestanaSolicitudes) =>
    filtrarSolicitudes(solicitudes, pestana, busqueda).length;
  return {
    TODAS: contar("TODAS"),
    PENDIENTES: contar("PENDIENTES"),
    ACEPTADAS: contar("ACEPTADAS"),
    RECHAZADAS: contar("RECHAZADAS"),
  };
}

export interface KpisSolicitudes {
  pendientes: number;
  borradores: number;
  aceptadas: number;
  /** Suma de los montos aprobados. */
  montoAprobado: number;
}

export function kpisSolicitudes(
  solicitudes: readonly SolicitudDeCredito[],
): KpisSolicitudes {
  const aceptadas = solicitudes.filter((s) => s.estado === "ACEPTADA");
  return {
    pendientes: solicitudes.filter((s) => s.estado === "PENDIENTE").length,
    borradores: solicitudes.filter((s) => s.estado === "BORRADOR").length,
    aceptadas: aceptadas.length,
    montoAprobado: sumar(aceptadas.map((s) => s.montoAprobado ?? 0)),
  };
}
