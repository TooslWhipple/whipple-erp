import { sumar } from "@/nucleo/dinero";
import type { FechaISO, Moneda } from "@/nucleo/tipos";

import {
  calcularLinea,
  estadoDeSolicitud,
  totalesDeCotizacionSolicitud,
} from "../dominio/solicitudes";
import type {
  CotizacionSolicitud,
  EstadoSolicitud,
  SolicitudCotizacion,
} from "../dominio/tipos";

/** Pills de la vista Solicitudes (decisión 14). */
export type FiltroSolicitud = "TODAS" | "VENCIDAS" | "URGENTES" | "A_TIEMPO";

const ESTADO_DE_FILTRO: Record<Exclude<FiltroSolicitud, "TODAS">, EstadoSolicitud> = {
  VENCIDAS: "PERDIDA",
  URGENTES: "URGENTE",
  A_TIEMPO: "A_TIEMPO",
};

/** Estado de cada solicitud, por id, según tenga o no cotización. */
export function estadosDeSolicitudes(
  solicitudes: readonly SolicitudCotizacion[],
  cotizaciones: readonly Pick<CotizacionSolicitud, "solicitudId">[],
  hoy: FechaISO,
): Map<string, EstadoSolicitud> {
  const cotizadas = new Set(cotizaciones.map((c) => c.solicitudId));
  return new Map(
    solicitudes.map((s) => [s.id, estadoDeSolicitud(s, cotizadas.has(s.id), hoy)]),
  );
}

export interface ConteoSolicitudes {
  TODAS: number;
  VENCIDAS: number;
  URGENTES: number;
  A_TIEMPO: number;
  /** Sin cotización: vencidas + urgentes + a tiempo. */
  abiertas: number;
  cotizadas: number;
}

export function conteoSolicitudes(
  estados: ReadonlyMap<string, EstadoSolicitud>,
): ConteoSolicitudes {
  const valores = [...estados.values()];
  const de = (estado: EstadoSolicitud) => valores.filter((e) => e === estado).length;
  const cotizadas = de("COTIZADA");
  return {
    TODAS: valores.length,
    VENCIDAS: de("PERDIDA"),
    URGENTES: de("URGENTE"),
    A_TIEMPO: de("A_TIEMPO"),
    abiertas: valores.length - cotizadas,
    cotizadas,
  };
}

/** Todas muestra también las cotizadas; las demás pills, solo las abiertas de su estado. */
export function filtrarSolicitudes(
  solicitudes: readonly SolicitudCotizacion[],
  estados: ReadonlyMap<string, EstadoSolicitud>,
  filtro: FiltroSolicitud,
): SolicitudCotizacion[] {
  if (filtro === "TODAS") {
    return [...solicitudes];
  }
  return solicitudes.filter((s) => estados.get(s.id) === ESTADO_DE_FILTRO[filtro]);
}

/** Perdidas: vencidas sin cotizar, de la que más tiempo lleva vencida. */
export function solicitudesPerdidas(
  solicitudes: readonly SolicitudCotizacion[],
  estados: ReadonlyMap<string, EstadoSolicitud>,
): SolicitudCotizacion[] {
  return solicitudes
    .filter((s) => estados.get(s.id) === "PERDIDA")
    .sort((a, b) => a.vigencia.localeCompare(b.vigencia));
}

export interface FilaHistorial {
  cotizacionId: string;
  solicitudId: string;
  folio: string;
  clienteId: string | undefined;
  fecha: FechaISO;
  moneda: Moneda;
  margen: number;
  lineas: number;
  /** Venta sin IVA, en MXN. */
  venta: number;
  /** Total con IVA, en MXN. */
  total: number;
  ganancia: number;
}

/** Cotizaciones enviadas con su venta y ganancia total en MXN, de la más reciente. */
export function historialDeCotizaciones(
  cotizaciones: readonly CotizacionSolicitud[],
  solicitudes: readonly SolicitudCotizacion[],
): FilaHistorial[] {
  const porId = new Map(solicitudes.map((s) => [s.id, s]));
  return cotizaciones
    .map((cotizacion) => {
      const solicitud = porId.get(cotizacion.solicitudId);
      const totales = totalesDeCotizacionSolicitud(cotizacion);
      return {
        cotizacionId: cotizacion.id,
        solicitudId: cotizacion.solicitudId,
        folio: solicitud?.folio ?? cotizacion.solicitudId,
        clienteId: solicitud?.clienteId,
        fecha: cotizacion.fecha,
        moneda: cotizacion.moneda,
        margen: cotizacion.margen,
        lineas: cotizacion.lineas.length,
        venta: totales.subtotal,
        total: totales.total,
        ganancia: totales.ganancia,
      };
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio));
}

export interface FilaLineaHistorial {
  id: string;
  folio: string;
  fecha: FechaISO;
  numeroPartida: number;
  marca: string;
  modelo: string;
  proveedor: string;
  cantidad: number;
  moneda: Moneda;
  /** En la moneda de la cotización. */
  precioUnitario: number;
  /** En MXN. */
  subtotal: number;
  ganancia: number;
}

/** Detalle por línea del historial. */
export function lineasDelHistorial(
  cotizaciones: readonly CotizacionSolicitud[],
  solicitudes: readonly SolicitudCotizacion[],
): FilaLineaHistorial[] {
  const folio = new Map(solicitudes.map((s) => [s.id, s.folio]));
  return cotizaciones
    .flatMap((cotizacion) =>
      cotizacion.lineas.map((linea) => {
        const calculo = calcularLinea(
          linea,
          cotizacion.moneda,
          cotizacion.tipoCambio,
          cotizacion.margen,
          cotizacion.tasaIva,
        );
        return {
          id: `${cotizacion.id}-${linea.numeroPartida}`,
          folio: folio.get(cotizacion.solicitudId) ?? cotizacion.solicitudId,
          fecha: cotizacion.fecha,
          numeroPartida: linea.numeroPartida,
          marca: linea.marca,
          modelo: linea.modelo,
          proveedor: linea.proveedor,
          cantidad: linea.cantidad,
          moneda: cotizacion.moneda,
          precioUnitario: calculo.precioUnitario,
          subtotal: calculo.subtotal,
          ganancia: calculo.ganancia,
        };
      }),
    )
    .sort(
      (a, b) =>
        b.fecha.localeCompare(a.fecha) ||
        b.folio.localeCompare(a.folio) ||
        a.numeroPartida - b.numeroPartida,
    );
}

/** Venta y ganancia sumadas del historial, en MXN. */
export function totalesDelHistorial(filas: readonly FilaHistorial[]): {
  venta: number;
  ganancia: number;
} {
  return {
    venta: sumar(filas.map((f) => f.venta)),
    ganancia: sumar(filas.map((f) => f.ganancia)),
  };
}
