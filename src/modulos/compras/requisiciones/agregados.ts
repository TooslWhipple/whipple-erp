import type { FechaISO } from "@/nucleo/tipos";

import { ESTADOS_REQUISICION } from "../dominio/compras";
import type { EstadoRequisicion, Requisicion } from "../dominio/tipos";

export type FiltroEstadoRequisicion = "TODAS" | EstadoRequisicion;

export const PESTANAS_REQUISICION: readonly FiltroEstadoRequisicion[] = [
  "TODAS",
  ...ESTADOS_REQUISICION,
];

/** Pendiente de atender (solicitada o aprobada) con la fecha requerida ya pasada. */
export function requisicionVencida(
  requisicion: Pick<Requisicion, "estado" | "fechaRequerida">,
  hoy: FechaISO,
): boolean {
  return (
    (requisicion.estado === "SOLICITADA" || requisicion.estado === "APROBADA") &&
    requisicion.fechaRequerida < hoy
  );
}

export interface KpisRequisiciones {
  porAprobar: number;
  aprobadasSinOrden: number;
  vencidas: number;
}

export function kpisRequisiciones(
  requisiciones: readonly Requisicion[],
  hoy: FechaISO,
): KpisRequisiciones {
  return {
    porAprobar: requisiciones.filter((r) => r.estado === "SOLICITADA").length,
    aprobadasSinOrden: requisiciones.filter((r) => r.estado === "APROBADA" && !r.ordenId)
      .length,
    vencidas: requisiciones.filter((r) => requisicionVencida(r, hoy)).length,
  };
}

export function conteoPorEstado(
  requisiciones: readonly Requisicion[],
): Record<FiltroEstadoRequisicion, number> {
  const conteo: Record<FiltroEstadoRequisicion, number> = {
    TODAS: requisiciones.length,
    BORRADOR: 0,
    SOLICITADA: 0,
    APROBADA: 0,
    RECHAZADA: 0,
    ORDENADA: 0,
  };
  for (const requisicion of requisiciones) {
    conteo[requisicion.estado] += 1;
  }
  return conteo;
}

/** Filtra por estado (o solo las vencidas) y ordena de la más reciente a la más antigua. */
export function filtrarRequisiciones(
  requisiciones: readonly Requisicion[],
  filtro: { estado: FiltroEstadoRequisicion; soloVencidas: boolean },
  hoy: FechaISO,
): Requisicion[] {
  return requisiciones
    .filter(
      (r) =>
        (filtro.estado === "TODAS" || r.estado === filtro.estado) &&
        (!filtro.soloVencidas || requisicionVencida(r, hoy)),
    )
    .sort((a, b) =>
      a.fecha === b.fecha
        ? b.folio.localeCompare(a.folio)
        : b.fecha.localeCompare(a.fecha),
    );
}
