import type { TonoChip } from "@/components/shared";
import type { Proveedor } from "@/modulos/catalogos";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { normalizarRfc } from "@/nucleo/rfc";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

import type { FacturaSat } from "./tipos";

/*
 * Discrepancias de facturas de proveedor (sub-plan 07, decisiones 12 y 13).
 * Lógica portada de FolySoft (`billing-summary.util.ts` y el mapper de
 * discrepancias de recepción): las facturas suman, las notas de crédito
 * restan y lo recibido se descuenta; con menos de un centavo de diferencia,
 * la orden está conciliada. La clave es la orden de compra.
 */

export type TipoDocumentoProveedor = "FACTURA" | "NOTA_DE_CREDITO";

/** Factura o nota de crédito del proveedor sobre una orden de compra. */
export interface DocumentoDeProveedor extends EntidadDeSucursal {
  ordenId: string;
  proveedorId: string;
  tipo: TipoDocumentoProveedor;
  folio: string;
  fecha: FechaISO;
  /** Con IVA y siempre positivo; la nota de crédito resta. */
  total: number;
  /** La factura del Buzón SAT que se ligó. */
  facturaSatId?: string;
}

export interface ResumenDeFacturacion {
  totalFacturado: number;
  totalNotasDeCredito: number;
  totalRecibido: number;
  /** Facturas − notas de crédito − recibido: positiva si se facturó de más. */
  discrepancia: number;
}

export type EstadoDiscrepancia = "PENDIENTE" | "CONCILIADA";

/** Lo que una pantalla de finanzas necesita de la orden, sin importar compras (decisión 14). */
export type OrdenParaDocumento = {
  id: string;
  proveedorId: string;
  sucursalId: string;
  cancelada: boolean;
};

/** Debajo de este valor absoluto, la diferencia se da por conciliada (regla de FolySoft). */
export const UMBRAL_DISCREPANCIA = 0.01;

export const ETIQUETA_TIPO_DOCUMENTO: Record<TipoDocumentoProveedor, string> = {
  FACTURA: "Factura",
  NOTA_DE_CREDITO: "Nota de crédito",
};

export const ETIQUETA_ESTADO_DISCREPANCIA: Record<EstadoDiscrepancia, string> = {
  PENDIENTE: "Pendiente",
  CONCILIADA: "Conciliada",
};

export const TONO_ESTADO_DISCREPANCIA: Record<EstadoDiscrepancia, TonoChip> = {
  PENDIENTE: "ambar",
  CONCILIADA: "verde",
};

/** Pendiente o conciliada, o la orden aún sin documentos del proveedor que comparar. */
export type EstatusDiscrepancia = EstadoDiscrepancia | "SIN_DOCUMENTOS";

export const ETIQUETA_ESTATUS_DISCREPANCIA: Record<EstatusDiscrepancia, string> = {
  ...ETIQUETA_ESTADO_DISCREPANCIA,
  SIN_DOCUMENTOS: "Sin documentos",
};

export const TONO_ESTATUS_DISCREPANCIA: Record<EstatusDiscrepancia, TonoChip> = {
  ...TONO_ESTADO_DISCREPANCIA,
  SIN_DOCUMENTOS: "neutro",
};

export function resumenDeFacturacion(
  documentos: readonly Pick<DocumentoDeProveedor, "tipo" | "total">[],
  totalRecibido: number,
): ResumenDeFacturacion {
  const totalFacturado = sumar(
    documentos.filter((d) => d.tipo === "FACTURA").map((d) => d.total),
  );
  const totalNotasDeCredito = sumar(
    documentos.filter((d) => d.tipo === "NOTA_DE_CREDITO").map((d) => d.total),
  );
  const recibido = redondearCentavos(totalRecibido);
  return {
    totalFacturado,
    totalNotasDeCredito,
    totalRecibido: recibido,
    discrepancia: redondearCentavos(totalFacturado - totalNotasDeCredito - recibido),
  };
}

export function hayDiscrepanciaAbierta(
  resumen: Pick<ResumenDeFacturacion, "discrepancia">,
): boolean {
  return Math.abs(resumen.discrepancia) > UMBRAL_DISCREPANCIA;
}

export function estadoDeDiscrepancia(
  resumen: Pick<ResumenDeFacturacion, "discrepancia">,
): EstadoDiscrepancia {
  return hayDiscrepanciaAbierta(resumen) ? "PENDIENTE" : "CONCILIADA";
}

/**
 * Facturas del Buzón SAT que se pueden ligar a una orden del proveedor
 * (decisión 13): recibidas, no descartadas, emitidas con el RFC del
 * proveedor y que ningún documento tenga ya ligada.
 */
export function documentosLigables(
  facturas: readonly FacturaSat[],
  ligadas: readonly Pick<DocumentoDeProveedor, "facturaSatId">[],
  proveedor: Pick<Proveedor, "rfc">,
): FacturaSat[] {
  const rfc = normalizarRfc(proveedor.rfc);
  const yaLigadas = new Set(
    ligadas.flatMap((d) => (d.facturaSatId ? [d.facturaSatId] : [])),
  );
  return facturas.filter(
    (factura) =>
      factura.tipo === "RECIBIDA" &&
      factura.estado !== "DESCARTADA" &&
      normalizarRfc(factura.rfcEmisor) === rfc &&
      !yaLigadas.has(factura.id),
  );
}
