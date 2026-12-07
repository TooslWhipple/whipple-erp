import type { ClasificacionGasto } from "@/modulos/catalogos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  coincideEstado,
  conteoPorEstado,
  filtrarPorDatos,
  type FiltroEstado,
  type FiltrosCuenta,
} from "../comun/filtros";
import type { CuentaPorPagar, Pago } from "../dominio/tipos";

/** Los filtros comunes más la clasificación del gasto. */
export interface FiltrosCuentaPorPagar extends FiltrosCuenta {
  clasificacion?: ClasificacionGasto;
}

const proveedorDe = (cuenta: CuentaPorPagar) => cuenta.proveedorId;

function porDatos(
  cuentas: readonly CuentaPorPagar[],
  filtros: FiltrosCuentaPorPagar,
): CuentaPorPagar[] {
  return filtrarPorDatos(cuentas, filtros, proveedorDe).filter(
    (cuenta) =>
      filtros.clasificacion === undefined ||
      cuenta.clasificacion === filtros.clasificacion,
  );
}

/** Cuentas que pasan los filtros: estado derivado, proveedor, proyecto, categoría, clasificación y fechas. */
export function filtrarCuentasPorPagar(
  cuentas: readonly CuentaPorPagar[],
  filtros: FiltrosCuentaPorPagar,
  hoy: FechaISO,
): CuentaPorPagar[] {
  return porDatos(cuentas, filtros).filter((cuenta) =>
    coincideEstado(cuenta, filtros.estado, hoy),
  );
}

/** Conteo de las pestañas de estado con los demás filtros aplicados. */
export function conteoPestanasPorPagar(
  cuentas: readonly CuentaPorPagar[],
  filtros: FiltrosCuentaPorPagar,
  hoy: FechaISO,
): Record<FiltroEstado, number> {
  return conteoPorEstado(porDatos(cuentas, filtros), hoy);
}

/** Pagos de la cuenta, de lo más antiguo a lo más reciente. */
export function pagosDeCuenta(cuenta: CuentaPorPagar, pagos: readonly Pago[]): Pago[] {
  return pagos
    .filter((pago) => pago.tipo === "PAGO" && pago.cuentaId === cuenta.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
}
