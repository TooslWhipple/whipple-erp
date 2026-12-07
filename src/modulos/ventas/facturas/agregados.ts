import {
  estadoDeCuenta,
  type CuentaPorCobrar,
  type EstadoCuenta,
} from "@/modulos/finanzas";
import { sumar } from "@/nucleo/dinero";
import { mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { ticketPromedio } from "../dominio/reportes";
import type { EstadoFactura, FacturaVenta } from "../dominio/tipos";
import { deVendedor, visiblesPara } from "../dominio/visibilidad";

export type FiltroEstadoFactura = EstadoFactura | "TODAS";

/** Lo que ve quien entra (decisión 7), filtrado por vendedor (solo con ver-equipo). */
export function facturasVisibles(
  facturas: readonly FacturaVenta[],
  alcance: { usuarioId: string | undefined; verEquipo: boolean },
  vendedorId: string,
): FacturaVenta[] {
  const visibles = visiblesPara(facturas, alcance.usuarioId, alcance.verEquipo);
  return alcance.verEquipo ? deVendedor(visibles, vendedorId) : visibles;
}

export function filtrarPorEstado(
  facturas: readonly FacturaVenta[],
  estado: FiltroEstadoFactura,
): FacturaVenta[] {
  return estado === "TODAS" ? [...facturas] : facturas.filter((f) => f.estado === estado);
}

export function conteoPorEstado(
  facturas: readonly FacturaVenta[],
): Record<FiltroEstadoFactura, number> {
  return {
    TODAS: facturas.length,
    VIGENTE: facturas.filter((f) => f.estado === "VIGENTE").length,
    CANCELADA: facturas.filter((f) => f.estado === "CANCELADA").length,
  };
}

/** El estado de cobro de una factura es el de su cuenta por cobrar; `null` si no la tiene. */
export function estadoDeCobro(
  factura: Pick<FacturaVenta, "id">,
  cuentas: ReadonlyMap<string, CuentaPorCobrar>,
  hoy: FechaISO,
): EstadoCuenta | null {
  const cuenta = cuentas.get(factura.id);
  return cuenta ? estadoDeCuenta(cuenta, hoy) : null;
}

export interface KpisFacturacion {
  /** Total con IVA de las vigentes del mes. */
  facturado: number;
  facturas: number;
  ticketPromedio: number;
  /** Saldo pendiente de las cuentas de las facturas vigentes del mes. */
  porCobrar: number;
}

/** Indicadores del mes de `hoy`; las facturas canceladas no cuentan. */
export function kpisDelMes(
  facturas: readonly FacturaVenta[],
  cuentas: ReadonlyMap<string, CuentaPorCobrar>,
  hoy: FechaISO,
): KpisFacturacion {
  const delMes = facturas.filter(
    (f) => f.estado === "VIGENTE" && mesDe(f.fecha) === mesDe(hoy),
  );
  const facturado = sumar(delMes.map((f) => f.total));
  return {
    facturado,
    facturas: delMes.length,
    ticketPromedio: ticketPromedio(facturado, delMes.length),
    porCobrar: sumar(
      delMes.map((f) => {
        const cuenta = cuentas.get(f.id);
        return cuenta && !cuenta.cancelada ? cuenta.saldo : 0;
      }),
    ),
  };
}
