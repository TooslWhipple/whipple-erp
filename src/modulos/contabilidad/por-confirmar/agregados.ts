import type { CuentaPorCobrar, CuentaPorPagar, FacturaSat } from "@/modulos/finanzas";
import { sumar } from "@/nucleo/dinero";
import { diasEntre, mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { totalesDePoliza } from "../dominio/polizas";
import {
  cuentasDeCfdiSinPoliza,
  esSugerida,
  motivoParaNoConfirmar,
} from "../dominio/sugeridas";
import type { Poliza } from "../dominio/tipos";

/*
 * Pólizas por confirmar (sub-plan 09 del catálogo 88, decisión 29): los
 * borradores sugeridos desde un CFDI, del más antiguo al más reciente.
 */

export type TipoSugerida = "INGRESO_POR_VENTA" | "EGRESO_POR_COMPRA";

export const ETIQUETA_TIPO_SUGERIDA: Record<TipoSugerida, string> = {
  INGRESO_POR_VENTA: "Ingreso por venta",
  EGRESO_POR_COMPRA: "Egreso por compra",
};

export interface FilaPorConfirmar {
  poliza: Poliza;
  cuenta?: CuentaPorCobrar | CuentaPorPagar;
  factura?: FacturaSat;
  tercero: string;
  tipo: TipoSugerida;
  importe: number;
  /** Días desde que se sugirió. */
  antiguedad: number;
  /** Por qué no se puede confirmar ni ajustar; sin él, se puede. */
  motivo?: string;
}

export interface KpisPorConfirmar {
  porConfirmar: number;
  importe: number;
  /** Días de la más antigua; `null` sin borradores. */
  masAntigua: number | null;
  confirmadasHoy: number;
}

/** El día (local) de un momento ISO. */
function diaDe(momento: string): FechaISO {
  return momento.slice(0, 10);
}

/**
 * Las filas de la pantalla: solo las pólizas sugeridas, con su cuenta, su
 * CFDI y su tercero, de la más antigua a la más reciente. `nombres` lleva de
 * un cliente o proveedor a su nombre.
 */
export function filasPorConfirmar(
  polizas: readonly Poliza[],
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  facturas: readonly FacturaSat[],
  nombres: ReadonlyMap<string, string>,
  hoy: FechaISO,
): FilaPorConfirmar[] {
  const porCobrar = new Map(cuentasPorCobrar.map((cuenta) => [cuenta.id, cuenta]));
  const porPagar = new Map(cuentasPorPagar.map((cuenta) => [cuenta.id, cuenta]));
  const porFactura = new Map(facturas.map((factura) => [factura.id, factura]));
  return polizas
    .filter(esSugerida)
    .map((poliza): FilaPorConfirmar => {
      const deVenta = poliza.origenTipo === "CXC";
      const id = poliza.origenId ?? "";
      const cuenta = deVenta ? porCobrar.get(id) : porPagar.get(id);
      const terceroId = cuenta
        ? "clienteId" in cuenta
          ? cuenta.clienteId
          : cuenta.proveedorId
        : undefined;
      const factura = cuenta?.origenId ? porFactura.get(cuenta.origenId) : undefined;
      const motivo = motivoParaNoConfirmar(poliza, cuenta);
      return {
        poliza,
        ...(cuenta ? { cuenta } : {}),
        ...(factura ? { factura } : {}),
        tercero: (terceroId && nombres.get(terceroId)) ?? "—",
        tipo: deVenta ? "INGRESO_POR_VENTA" : "EGRESO_POR_COMPRA",
        importe: totalesDePoliza(poliza).cargos,
        antiguedad: Math.max(0, diasEntre(diaDe(poliza.creadoEn), hoy)),
        ...(motivo ? { motivo } : {}),
      };
    })
    .sort(
      (a, b) =>
        a.poliza.creadoEn.localeCompare(b.poliza.creadoEn) ||
        a.poliza.folio.localeCompare(b.poliza.folio),
    );
}

/**
 * Indicadores: cuántas esperan, su importe, los días de la más antigua y las
 * sugeridas que se confirmaron hoy (automáticas de cuenta aplicadas hoy).
 */
export function kpisPorConfirmar(
  filas: readonly FilaPorConfirmar[],
  polizas: readonly Poliza[],
  hoy: FechaISO,
): KpisPorConfirmar {
  return {
    porConfirmar: filas.length,
    importe: sumar(filas.map((fila) => fila.importe)),
    masAntigua: filas.length === 0 ? null : Math.max(...filas.map((f) => f.antiguedad)),
    confirmadasHoy: polizas.filter(
      (poliza) =>
        poliza.origen === "AUTOMATICA" &&
        poliza.estado === "APLICADA" &&
        (poliza.origenTipo === "CXC" || poliza.origenTipo === "CXP") &&
        // Las generadas nacen aplicadas; una confirmada se aplicó después de crearse.
        poliza.creadoEn !== poliza.actualizadoEn &&
        diaDe(poliza.actualizadoEn) === hoy,
    ).length,
  };
}

/**
 * Cuántos CFDI del mes («AAAA-MM») pasarán a borrador al generar con la
 * contabilidad automática prendida: «Generar pólizas del mes» no los cuenta
 * como operaciones sin póliza.
 */
export function cfdiPorSugerirDelMes(
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  polizas: readonly Poliza[],
  mes: string,
  hoy: FechaISO,
): number {
  return cuentasDeCfdiSinPoliza(cuentasPorCobrar, cuentasPorPagar, polizas, hoy).filter(
    ({ cuenta }) => mesDe(cuenta.fechaEmision) === mes,
  ).length;
}
