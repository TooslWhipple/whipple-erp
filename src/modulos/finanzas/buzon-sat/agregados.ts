import { sumar } from "@/nucleo/dinero";
import { mesDe } from "@/nucleo/fechas";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { EstadoFacturaSat, FacturaSat, TipoFacturaSat } from "../dominio/tipos";

export type FiltroEstadoFactura = "TODAS" | EstadoFacturaSat;

export interface KpisBuzon {
  nuevas: number;
  registradasEnElMes: number;
  /** Total de las nuevas en MXN. */
  porRegistrar: number;
}

/** Indicadores del buzón: nuevas, registradas en el mes y el importe por registrar (MXN). */
export function kpisBuzon(facturas: readonly FacturaSat[], hoy: FechaISO): KpisBuzon {
  const nuevas = facturas.filter((factura) => factura.estado === "NUEVA");
  return {
    nuevas: nuevas.length,
    registradasEnElMes: facturas.filter(
      (factura) =>
        factura.estado === "REGISTRADA" &&
        mesDe(factura.actualizadoEn.slice(0, 10)) === mesDe(hoy),
    ).length,
    porRegistrar: sumar(
      nuevas
        .filter((factura) => factura.moneda === "MXN")
        .map((factura) => factura.total),
    ),
  };
}

/** La última sincronización es el alta más reciente de una factura del buzón (decisión 6). */
export function ultimaSincronizacion(
  facturas: readonly FacturaSat[],
): MomentoISO | undefined {
  return facturas.reduce<MomentoISO | undefined>(
    (ultima, factura) =>
      ultima === undefined || factura.creadoEn > ultima ? factura.creadoEn : ultima,
    undefined,
  );
}

/** Facturas de la pestaña (recibidas o emitidas) y del estado, de la más reciente a la más antigua. */
export function filtrarFacturas(
  facturas: readonly FacturaSat[],
  tipo: TipoFacturaSat,
  estado: FiltroEstadoFactura,
): FacturaSat[] {
  return facturas
    .filter(
      (factura) =>
        factura.tipo === tipo && (estado === "TODAS" || factura.estado === estado),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio));
}

/** Conteo de las pestañas de estado dentro del tipo. */
export function conteoPorEstadoFactura(
  facturas: readonly FacturaSat[],
  tipo: TipoFacturaSat,
): Record<FiltroEstadoFactura, number> {
  const delTipo = facturas.filter((factura) => factura.tipo === tipo);
  const contar = (estado: EstadoFacturaSat) =>
    delTipo.filter((factura) => factura.estado === estado).length;
  return {
    TODAS: delTipo.length,
    NUEVA: contar("NUEVA"),
    REGISTRADA: contar("REGISTRADA"),
    DESCARTADA: contar("DESCARTADA"),
  };
}

/** Qué pasó con la póliza sugerida al registrar un CFDI (contabilidad automática). */
export type PolizaAlRegistrar =
  | { tipo: "SUGERIDA"; folio: string }
  | { tipo: "SIN_POLIZA" }
  | { tipo: "ERROR"; motivo: string };

/**
 * El aviso de éxito al registrar una factura del buzón: la cuenta que se
 * creó y, con la contabilidad automática, el folio de la póliza sugerida o
 * que no se pudo sugerir (la factura queda registrada igual).
 */
export function avisoDeRegistro(
  recibida: boolean,
  cuenta: { folio: string },
  resultado: PolizaAlRegistrar,
): string {
  const registrada = `Factura registrada como cuenta ${recibida ? "por pagar" : "por cobrar"} ${cuenta.folio}.`;
  if (resultado.tipo === "SUGERIDA") {
    return `${registrada} Póliza sugerida ${resultado.folio}: confírmala en Pólizas por confirmar.`;
  }
  if (resultado.tipo === "ERROR") {
    return `${registrada} La póliza no se pudo sugerir: ${resultado.motivo}`;
  }
  return registrada;
}
