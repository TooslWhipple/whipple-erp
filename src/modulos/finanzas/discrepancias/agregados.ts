import {
  totalRecibidoDeOrden,
  type OrdenCompra,
  type Recepcion,
} from "@/modulos/compras";
import type { FechaISO } from "@/nucleo/tipos";

import {
  estadoDeDiscrepancia,
  resumenDeFacturacion,
  type DocumentoDeProveedor,
  type EstatusDiscrepancia,
  type OrdenParaDocumento,
  type ResumenDeFacturacion,
} from "../dominio/discrepancias";

/*
 * Filas de la pantalla Discrepancias de facturas (captura p11-2, decisión 12
 * del sub-plan 07): una por orden de compra no cancelada con algo recibido.
 * Este archivo importa compras: solo lo cargan la pantalla y la alerta, nunca
 * el índice de finanzas (decisión 14). El estatus, sus etiquetas y sus tonos
 * viven en el dominio, que también los usa compras.
 */

export {
  ETIQUETA_ESTATUS_DISCREPANCIA as ETIQUETA_ESTATUS,
  TONO_ESTATUS_DISCREPANCIA as TONO_ESTATUS,
  type EstatusDiscrepancia,
} from "../dominio/discrepancias";

export type FiltroEstatus = "TODAS" | EstatusDiscrepancia;

export const FILTROS_ESTATUS: readonly FiltroEstatus[] = [
  "TODAS",
  "PENDIENTE",
  "CONCILIADA",
  "SIN_DOCUMENTOS",
];

export interface FilaDiscrepancia {
  orden: OrdenCompra;
  proveedor: string;
  /** La fecha de la última recepción de la orden. */
  ultimaRecepcion: FechaISO | undefined;
  /** Recibido con su IVA proporcional (`totalRecibidoDeOrden`). */
  totalArticulos: number;
  resumen: ResumenDeFacturacion;
  estatus: EstatusDiscrepancia;
  documentos: DocumentoDeProveedor[];
}

/** Lo que los servicios de documentos necesitan de una orden (sin importar compras). */
export function ordenParaDocumento(
  orden: Pick<OrdenCompra, "id" | "folio" | "proveedorId" | "sucursalId" | "cancelada">,
): OrdenParaDocumento & { folio: string } {
  return {
    id: orden.id,
    folio: orden.folio,
    proveedorId: orden.proveedorId,
    sucursalId: orden.sucursalId,
    cancelada: orden.cancelada,
  };
}

/** Órdenes no canceladas con algo recibido, de la recepción más reciente a la más antigua. */
export function filasDeDiscrepancias(
  ordenes: readonly OrdenCompra[],
  recepciones: readonly Pick<Recepcion, "ordenId" | "fecha">[],
  documentos: readonly DocumentoDeProveedor[],
  nombreProveedor: ReadonlyMap<string, string>,
): FilaDiscrepancia[] {
  const ultimaPorOrden = new Map<string, FechaISO>();
  for (const recepcion of recepciones) {
    const actual = ultimaPorOrden.get(recepcion.ordenId);
    if (actual === undefined || recepcion.fecha > actual) {
      ultimaPorOrden.set(recepcion.ordenId, recepcion.fecha);
    }
  }
  return ordenes
    .filter(
      (orden) =>
        !orden.cancelada &&
        orden.partidas.some((partida) => partida.cantidadRecibida > 0),
    )
    .map((orden): FilaDiscrepancia => {
      const propios = documentos.filter((documento) => documento.ordenId === orden.id);
      const totalArticulos = totalRecibidoDeOrden(orden);
      const resumen = resumenDeFacturacion(propios, totalArticulos);
      return {
        orden,
        proveedor: nombreProveedor.get(orden.proveedorId) ?? "Proveedor sin registro",
        ultimaRecepcion: ultimaPorOrden.get(orden.id),
        totalArticulos,
        resumen,
        estatus: propios.length === 0 ? "SIN_DOCUMENTOS" : estadoDeDiscrepancia(resumen),
        documentos: propios,
      };
    })
    .sort(
      (a, b) =>
        (b.ultimaRecepcion ?? "").localeCompare(a.ultimaRecepcion ?? "") ||
        a.orden.folio.localeCompare(b.orden.folio),
    );
}

export function filtrarPorEstatus(
  filas: readonly FilaDiscrepancia[],
  filtro: FiltroEstatus,
): FilaDiscrepancia[] {
  return filtro === "TODAS"
    ? [...filas]
    : filas.filter((fila) => fila.estatus === filtro);
}

export function conteoPorEstatus(
  filas: readonly FilaDiscrepancia[],
): Record<FiltroEstatus, number> {
  return Object.fromEntries(
    FILTROS_ESTATUS.map((filtro) => [filtro, filtrarPorEstatus(filas, filtro).length]),
  ) as Record<FiltroEstatus, number>;
}
