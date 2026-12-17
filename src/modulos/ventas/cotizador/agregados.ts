import type { TonoChip } from "@/components/shared";
import { pasoActual } from "@/nucleo/autorizaciones/reglas";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { formatCantidad, formatNumero } from "@/nucleo/formato";

import {
  PASO_DIRECCION_COTIZADOR,
  PASO_GERENTE_COTIZADOR,
  TOPE_DESCUENTO_GERENTE,
  disponibilidadDeLinea,
  porcentajeDisponible,
  type DisponibilidadDeLinea,
  type LineaDelCotizador,
  type NivelDeMargen,
  type TramoDeDescuento,
} from "../dominio/cotizador";
import type { ExistenciaEnBase } from "../datos/servicios-cotizador";

/*
 * Textos y tonos de las piezas del cotizador (sub-plan 13 del catálogo 88):
 * funciones puras sobre el resumen del dominio, para que la pantalla solo pinte.
 */

export const ETIQUETA_NIVEL_DE_MARGEN: Readonly<Record<NivelDeMargen, string>> = {
  OBJETIVO: "En objetivo",
  ENTRE_PISO_Y_OBJETIVO: "Entre piso y objetivo",
  BAJO_PISO: "Bajo el piso",
};

export const TONO_NIVEL_DE_MARGEN: Readonly<Record<NivelDeMargen, TonoChip>> = {
  OBJETIVO: "verde",
  ENTRE_PISO_Y_OBJETIVO: "ambar",
  BAJO_PISO: "rojo",
};

/** El mismo nivel en el vocabulario de tonos de `KpiCard`. */
export const TONO_KPI_NIVEL_DE_MARGEN: Readonly<
  Record<NivelDeMargen, "positivo" | "alerta" | "peligro">
> = {
  OBJETIVO: "positivo",
  ENTRE_PISO_Y_OBJETIVO: "alerta",
  BAJO_PISO: "peligro",
};

/** Los tres tramos de la barra segmentada, en orden. */
export const TRAMOS_DE_DESCUENTO: readonly {
  tramo: TramoDeDescuento;
  rango: string;
  quien: string;
}[] = [
  { tramo: "SIN_APROBACION", rango: "0%", quien: "Sin aprobación" },
  {
    tramo: "GERENTE",
    rango: `1 a ${TOPE_DESCUENTO_GERENTE}%`,
    quien: PASO_GERENTE_COTIZADOR.etiqueta,
  },
  {
    tramo: "DIRECCION",
    rango: `más de ${TOPE_DESCUENTO_GERENTE}%`,
    quien: PASO_DIRECCION_COTIZADOR.etiqueta,
  },
];

/** «Sin aprobación», «1 nivel» o «2 niveles». */
export function textoDeAprobacion(pasos: readonly unknown[]): string {
  return pasos.length === 0
    ? "Sin aprobación"
    : formatCantidad(pasos.length, "nivel", "niveles");
}

/** Quién aprueba, en orden: «Aprueba Gerente comercial» o «Aprueban … y …». */
export function quienAprueba(pasos: readonly { etiqueta: string }[]): string {
  if (pasos.length === 0)
    return "El vendedor envía la cotización sin pedir autorización.";
  const nombres = pasos.map((p) => p.etiqueta).join(" y luego ");
  return pasos.length === 1 ? `Aprueba ${nombres}.` : `Aprueban ${nombres}.`;
}

/** «necesita 132 · disponibles 220». */
export function textoDeDisponibilidad(
  linea: Pick<DisponibilidadDeLinea, "necesita" | "disponibles">,
): string {
  return `necesita ${formatNumero(linea.necesita)} · disponibles ${formatNumero(linea.disponibles)}`;
}

export function tonoDeDisponibilidad(
  linea: Pick<DisponibilidadDeLinea, "alcanza">,
): TonoChip {
  return linea.alcanza ? "verde" : "rojo";
}

/**
 * Disponibilidad de las líneas en la base: una fila por producto
 * inventariable (sumando si se repite) y el porcentaje que alcanza. Una línea
 * no inventariable no necesita existencia: cuenta como disponible (decisión 7).
 */
export function disponibilidadDeLineas(
  lineas: readonly LineaDelCotizador[],
  porProducto: ReadonlyMap<string, ExistenciaEnBase>,
): { filas: DisponibilidadDeLinea[]; porcentaje: number } {
  const necesidades = new Map<string, number>();
  for (const linea of lineas) {
    if (!linea.producto.inventariable) continue;
    necesidades.set(
      linea.producto.id,
      (necesidades.get(linea.producto.id) ?? 0) + linea.cantidad,
    );
  }
  const filas = [...necesidades].map(([productoId, necesita]) => {
    const existencia = porProducto.get(productoId);
    return disponibilidadDeLinea(
      productoId,
      necesita,
      existencia?.enBase ?? 0,
      existencia?.comprometidos ?? 0,
    );
  });
  const sinExistencia = lineas
    .filter((linea) => !linea.producto.inventariable)
    .map((linea) => disponibilidadDeLinea(linea.producto.id, 0, 0, 0));
  return { filas, porcentaje: porcentajeDisponible([...filas, ...sinExistencia]) };
}

/** Cómo va la autorización de una cotización del cotizador, para su chip y su detalle. */
export interface EstadoDeAprobacionVisible {
  etiqueta: string;
  tono: TonoChip;
  detalle?: string;
}

/** «del Gerente comercial» o «de Dirección comercial», por el permiso del paso. */
const PENDIENTE_DE: Readonly<Record<string, string>> = {
  [PASO_GERENTE_COTIZADOR.permiso]: `del ${PASO_GERENTE_COTIZADOR.etiqueta}`,
  [PASO_DIRECCION_COTIZADOR.permiso]: `de ${PASO_DIRECCION_COTIZADOR.etiqueta}`,
};

export function estadoDeAprobacionVisible(
  autorizacion: Autorizacion | undefined,
  exige: boolean,
  cubre: boolean,
): EstadoDeAprobacionVisible {
  if (!exige) return { etiqueta: "Sin aprobación", tono: "neutro" };
  if (cubre) return { etiqueta: "Autorizada", tono: "verde" };
  switch (autorizacion?.estado) {
    case "PENDIENTE": {
      const paso = pasoActual(autorizacion);
      return {
        etiqueta: paso
          ? `Pendiente ${PENDIENTE_DE[paso.permiso] ?? `de ${paso.etiqueta}`}`
          : "Pendiente",
        tono: "ambar",
        detalle: `Solicitud ${autorizacion.folio}.`,
      };
    }
    case "RECHAZADA":
      return {
        etiqueta: "Rechazada",
        tono: "rojo",
        detalle: autorizacion.pasos.find((p) => p.decision === "RECHAZAR")?.comentario,
      };
    case "AUTORIZADA":
      return {
        etiqueta: "Autorización vencida",
        tono: "rojo",
        detalle: "El descuento subió después de autorizarse: vuelve a solicitarla.",
      };
    default:
      return { etiqueta: "Sin solicitar", tono: "morado" };
  }
}
