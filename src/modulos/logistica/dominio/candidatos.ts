import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";
import type { Pedido, PrioridadDeAgenda } from "@/modulos/ventas";

import type { EstadoParada, RutaDeReparto } from "./tipos";

/* Qué se ofrece al armar una ruta nueva (decisión 15). */

/** Días hacia adelante de entrega que entran a una ruta de reparto (los vencidos también). */
export const DIAS_DE_HORIZONTE_DE_REPARTO = 7;
/** Paradas como máximo en una ruta de visitas. */
export const MAXIMO_DE_VISITAS = 12;

/** Estados de una parada que dejan el pedido libre para reprogramarlo. */
const REPROGRAMABLES: readonly EstadoParada[] = ["NO_ENTREGADA", "OMITIDA"];

/**
 * Pedidos que ya no se pueden poner en otra ruta: los que están en una ruta
 * no cancelada, salvo que su parada quedara no entregada u omitida, y los ya
 * entregados en cualquier ruta, aunque se cancelara después.
 */
export function pedidosOcupados(
  rutas: readonly Pick<RutaDeReparto, "estado" | "paradas">[],
): Set<string> {
  const ocupados = new Set<string>();
  for (const ruta of rutas) {
    for (const parada of ruta.paradas) {
      if (!parada.pedidoId) continue;
      const entregado = parada.estado === "ENTREGADA";
      const vigente =
        ruta.estado !== "CANCELADA" && !REPROGRAMABLES.includes(parada.estado);
      if (entregado || vigente) ocupados.add(parada.pedidoId);
    }
  }
  return ocupados;
}

/**
 * Pedidos abiertos con entrega hasta el horizonte (vencidos incluidos) que no
 * están ocupados (`pedidosOcupados`). Ordenados por fecha de entrega: los
 * vencidos primero.
 */
export function pedidosPorRepartir(
  pedidos: readonly Pedido[],
  rutas: readonly Pick<RutaDeReparto, "estado" | "paradas">[],
  hoy: FechaISO,
): Pedido[] {
  const limite = sumarDias(hoy, DIAS_DE_HORIZONTE_DE_REPARTO);
  const ocupados = pedidosOcupados(rutas);
  return pedidos
    .filter(
      (p) =>
        p.estado === "ABIERTO" &&
        p.fechaEntrega !== undefined &&
        p.fechaEntrega <= limite &&
        !ocupados.has(p.id),
    )
    .sort(
      (a, b) =>
        (a.fechaEntrega ?? "").localeCompare(b.fechaEntrega ?? "") ||
        a.folio.localeCompare(b.folio),
    );
}

/** Un cliente que conviene visitar, con el motivo y la prioridad de la agenda. */
export interface CandidatoDeVisita {
  clienteId: string;
  motivo: string;
  prioridad: PrioridadDeAgenda;
}

const ORDEN_PRIORIDAD: Readonly<Record<PrioridadDeAgenda, number>> = {
  ALTA: 0,
  MEDIA: 1,
  BAJA: 2,
};

/** Ordena por prioridad (alta, media, baja) y motivo, sin repetir cliente y hasta el tope. */
export function proponerVisitas(
  candidatos: readonly CandidatoDeVisita[],
  tope: number = MAXIMO_DE_VISITAS,
): CandidatoDeVisita[] {
  const ordenados = [...candidatos].sort(
    (a, b) =>
      ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad] ||
      a.motivo.localeCompare(b.motivo),
  );
  const vistos = new Set<string>();
  const propuesta: CandidatoDeVisita[] = [];
  for (const candidato of ordenados) {
    if (propuesta.length >= tope) break;
    if (vistos.has(candidato.clienteId)) continue;
    vistos.add(candidato.clienteId);
    propuesta.push(candidato);
  }
  return propuesta;
}
