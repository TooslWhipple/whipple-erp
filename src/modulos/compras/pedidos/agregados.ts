import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { pendientePorRecibir } from "../dominio/compras";
import {
  etapaEfectiva,
  etiquetaDeEtapa,
  pedidosAbiertos,
  piezasEnBackorder,
  retrasoEnDias,
  seguimientoDe,
  type DatosDeSeguimiento,
  type EtapaDePedido,
  type EventoDePedido,
} from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";

/*
 * Agregados de la pantalla Pedidos y backorder (captura `p05-2`): la lista
 * de pedidos abiertos con su seguimiento (o el de omisión), sus tarjetas y la
 * actividad reciente de todas las bitácoras.
 */

/** Sin una entrada de bitácora en estos días, el pedido cuenta como «sin aviso». */
const DIAS_SIN_AVISO = 3;
/** Entradas que muestra «Actividad reciente». */
const ACTIVIDAD_MAXIMA = 8;

/** Un pedido abierto de la lista. */
export interface FilaPedido {
  orden: OrdenCompra;
  seguimiento: DatosDeSeguimiento;
  /** La partida con más piezas por recibir. */
  productoPrincipal: string;
  partidas: number;
  piezas: number;
  proveedor: string;
  almacen: string;
  etapa: EtapaDePedido;
  etiquetaEtapa: string;
  retraso: number;
}

/** Los pedidos abiertos con su seguimiento, del más retrasado al menos; empates por fecha comprometida. */
export function filasDePedidos(
  ordenes: readonly OrdenCompra[],
  seguimientos: readonly DatosDeSeguimiento[],
  nombres: {
    proveedores: ReadonlyMap<string, string>;
    almacenes: ReadonlyMap<string, string>;
  },
  hoy: FechaISO,
): FilaPedido[] {
  return pedidosAbiertos(ordenes)
    .map((orden): FilaPedido => {
      const seguimiento = seguimientoDe(orden, seguimientos);
      const pendientes = pendientePorRecibir(orden).filter((p) => p.pendiente > 0);
      const mayor = [...pendientes].sort((a, b) => b.pendiente - a.pendiente)[0];
      const principal = orden.partidas.find((p) => p.id === mayor?.partidaId);
      return {
        orden,
        seguimiento,
        productoPrincipal: principal?.descripcion ?? orden.partidas[0]?.descripcion ?? "",
        ...piezasEnBackorder([orden]),
        proveedor: nombres.proveedores.get(orden.proveedorId) ?? orden.proveedorId,
        almacen: nombres.almacenes.get(orden.almacenId) ?? orden.almacenId,
        etapa: etapaEfectiva(seguimiento, orden),
        etiquetaEtapa: etiquetaDeEtapa(seguimiento, orden),
        retraso: retrasoEnDias(seguimiento, orden, hoy),
      };
    })
    .sort(
      (a, b) =>
        b.retraso - a.retraso ||
        a.seguimiento.fechaComprometida.localeCompare(b.seguimiento.fechaComprometida) ||
        a.orden.folio.localeCompare(b.orden.folio),
    );
}

/** Las tarjetas: pedidos abiertos, con retraso y sin aviso en los últimos 3 días. */
export function indicadoresDePedidos(
  filas: readonly FilaPedido[],
  hoy: FechaISO,
): { abiertos: number; conRetraso: number; sinAviso: number } {
  const desde = sumarDias(hoy, -DIAS_SIN_AVISO);
  return {
    abiertos: filas.length,
    conRetraso: filas.filter((f) => f.retraso > 0).length,
    sinAviso: filas.filter(
      (f) => !f.seguimiento.bitacora.some((e) => e.momento.slice(0, 10) >= desde),
    ).length,
  };
}

/** Una entrada de «Actividad reciente» con el folio de su orden. */
export interface EntradaDeActividad {
  id: string;
  ordenId: string;
  folio: string;
  evento: EventoDePedido;
}

/** Las entradas más nuevas de todas las bitácoras, de la más nueva a la más vieja. */
export function actividadReciente(
  filas: readonly Pick<FilaPedido, "orden" | "seguimiento">[],
  limite: number = ACTIVIDAD_MAXIMA,
): EntradaDeActividad[] {
  return filas
    .flatMap((fila) =>
      fila.seguimiento.bitacora.map((evento, i) => ({
        id: `${fila.orden.id}:${i}`,
        ordenId: fila.orden.id,
        folio: fila.orden.folio,
        evento,
      })),
    )
    .sort((a, b) => b.evento.momento.localeCompare(a.evento.momento))
    .slice(0, limite);
}
