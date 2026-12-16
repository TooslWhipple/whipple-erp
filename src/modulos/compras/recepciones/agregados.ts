import {
  estadoDeDiscrepancia,
  resumenDeFacturacion,
  type DocumentoDeProveedor,
  type EstatusDiscrepancia,
  type ResumenDeFacturacion,
} from "@/modulos/finanzas";

import { totalRecibidoDeOrden } from "../dominio/compras";
import type { FilaRecepcion } from "../dominio/recepciones";
import type { OrdenCompra } from "../dominio/tipos";

/*
 * Agregados de Recepción de mercancía (captura `p10-2`): las líneas del
 * detalle, con su costeo cuando lo tiene, y el chip de facturación de la orden
 * con los documentos de proveedor del 07 (solo lectura: el costeo no cambia lo
 * que se compara contra las facturas). El estatus del chip, sus etiquetas y
 * sus tonos son los del 07 (`EstatusDiscrepancia`).
 */

/** La facturación de la orden contra lo recibido al costo de la orden. */
export function facturacionDeOrden(
  orden: Pick<OrdenCompra, "id" | "partidas" | "iva">,
  documentos: readonly Pick<DocumentoDeProveedor, "ordenId" | "tipo" | "total">[],
): { estado: EstatusDiscrepancia; resumen?: ResumenDeFacturacion } {
  const propios = documentos.filter((d) => d.ordenId === orden.id);
  if (propios.length === 0) {
    return { estado: "SIN_DOCUMENTOS" };
  }
  const resumen = resumenDeFacturacion(propios, totalRecibidoDeOrden(orden));
  return { estado: estadoDeDiscrepancia(resumen), resumen };
}

/** Una línea del detalle de una recepción; con costeo, su gasto y su costo final. */
export interface LineaDeDetalle {
  partidaId: string;
  descripcion: string;
  cantidad: number;
  costoOrden: number;
  gasto?: number;
  costoFinal?: number;
}

/** Las líneas de la recepción (o de la precaptura), con el costeo si ya lo tiene. */
export function lineasDeDetalle(
  fila: Pick<FilaRecepcion, "orden" | "recepcion" | "expediente">,
): LineaDeDetalle[] {
  const costeo = fila.expediente?.costeo;
  if (costeo) {
    return costeo.lineas.map((l) => ({ ...l }));
  }
  const lineas = fila.recepcion?.lineas ?? fila.expediente?.lineas ?? [];
  return lineas
    .filter((l) => l.cantidad > 0)
    .map((linea) => {
      const partida = fila.orden.partidas.find((p) => p.id === linea.partidaId);
      return {
        partidaId: linea.partidaId,
        descripcion: partida?.descripcion ?? linea.partidaId,
        cantidad: linea.cantidad,
        costoOrden: partida?.costoUnitario ?? 0,
      };
    });
}
