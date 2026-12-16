import type { FechaISO } from "@/nucleo/tipos";

import {
  ordenesPendientesDeLlegar,
  textoDeLlegada,
  type EstadoDeLlegada,
  type LlegadaDeOrden,
} from "../dominio/llegadas";
import {
  piezasEnBackorder,
  seguimientoDe,
  type DatosDeSeguimiento,
} from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";

/*
 * Agregados de Recepción con documentos (captura `p25-1`): la tabla de
 * órdenes pendientes de llegar y sus tres tarjetas.
 */

/** Una orden abierta de la tabla, con su llegada si ya se marcó. */
export interface FilaLlegada {
  orden: OrdenCompra;
  llegada?: LlegadaDeOrden;
  estado: EstadoDeLlegada;
  proveedor: string;
  piezas: number;
  fechaComprometida: FechaISO;
  /** «Llegó · 17:40» o «En ruta». */
  texto: string;
}

/** Las órdenes abiertas con su estado de llegada, de la comprometida más próxima a la más lejana. */
export function filasDeLlegadas(
  ordenes: readonly OrdenCompra[],
  llegadas: readonly LlegadaDeOrden[],
  seguimientos: readonly DatosDeSeguimiento[],
  proveedores: ReadonlyMap<string, string>,
): FilaLlegada[] {
  return ordenesPendientesDeLlegar(ordenes, llegadas)
    .map(({ orden, llegada, estado }) => ({
      orden,
      ...(llegada ? { llegada } : {}),
      estado,
      proveedor: proveedores.get(orden.proveedorId) ?? orden.proveedorId,
      piezas: piezasEnBackorder([orden]).piezas,
      fechaComprometida: seguimientoDe(orden, seguimientos).fechaComprometida,
      texto: textoDeLlegada(llegada),
    }))
    .sort(
      (a, b) =>
        a.fechaComprometida.localeCompare(b.fechaComprometida) ||
        a.orden.folio.localeCompare(b.orden.folio),
    );
}

/** Las tres tarjetas: órdenes en ruta, llegadas sin confirmar y confirmadas. */
export function tarjetasDeLlegadas(filas: readonly Pick<FilaLlegada, "estado">[]): {
  enRuta: number;
  sinConfirmar: number;
  confirmadas: number;
} {
  return {
    enRuta: filas.filter((f) => f.estado === "EN_RUTA").length,
    sinConfirmar: filas.filter((f) => f.estado === "LLEGO").length,
    confirmadas: filas.filter((f) => f.estado === "CONFIRMADA").length,
  };
}
