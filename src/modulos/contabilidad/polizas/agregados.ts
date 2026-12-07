import type { Categoria } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar, Pago } from "@/modulos/finanzas";
import { mesDe, sumarMeses } from "@/nucleo/fechas";
import { normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { esMesGenerable, polizasPorGenerar } from "../dominio/automaticas";
import {
  AVISO_FALTA_CUENTA_DE_SISTEMA,
  esAfectable,
  faltaCuentaDeSistema,
} from "../dominio/cuentas";
import type { CuentaContable, EstadoPoliza, Poliza, TipoPoliza } from "../dominio/tipos";

/*
 * Vista-modelo de la pantalla de pólizas: filtros, indicadores del mes,
 * operaciones de finanzas sin póliza y opciones de cuentas y meses.
 */

export type FiltroTipoPoliza = "TODOS" | TipoPoliza;
export type FiltroEstadoPoliza = "TODOS" | EstadoPoliza;

export interface FiltrosPolizas {
  tipo: FiltroTipoPoliza;
  estado: FiltroEstadoPoliza;
  /** "AAAA-MM"; `null`: todos los meses. */
  mes: string | null;
  busqueda: string;
}

/** Combina tipo, estado, mes y búsqueda (folio o concepto); de la más reciente a la más antigua. */
export function filtrarPolizas(
  polizas: readonly Poliza[],
  filtros: FiltrosPolizas,
): Poliza[] {
  const texto = normalizarBusqueda(filtros.busqueda);
  return polizas
    .filter(
      (poliza) =>
        (filtros.tipo === "TODOS" || poliza.tipo === filtros.tipo) &&
        (filtros.estado === "TODOS" || poliza.estado === filtros.estado) &&
        (filtros.mes === null || mesDe(poliza.fecha) === filtros.mes) &&
        (texto === "" ||
          normalizarBusqueda(`${poliza.folio} ${poliza.concepto}`).includes(texto)),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio));
}

/** Conteo para las pestañas, respetando los demás filtros. */
export function conteoPorTipoYEstado(
  polizas: readonly Poliza[],
  filtros: FiltrosPolizas,
): {
  tipo: Record<FiltroTipoPoliza, number>;
  estado: Record<FiltroEstadoPoliza, number>;
} {
  const porTipo = filtrarPolizas(polizas, { ...filtros, tipo: "TODOS" });
  const porEstado = filtrarPolizas(polizas, { ...filtros, estado: "TODOS" });
  const deTipo = (tipo: TipoPoliza) => porTipo.filter((p) => p.tipo === tipo).length;
  const deEstado = (estado: EstadoPoliza) =>
    porEstado.filter((p) => p.estado === estado).length;
  return {
    tipo: {
      TODOS: porTipo.length,
      INGRESO: deTipo("INGRESO"),
      EGRESO: deTipo("EGRESO"),
      DIARIO: deTipo("DIARIO"),
    },
    estado: {
      TODOS: porEstado.length,
      BORRADOR: deEstado("BORRADOR"),
      APLICADA: deEstado("APLICADA"),
      CANCELADA: deEstado("CANCELADA"),
    },
  };
}

export interface OperacionesSinPoliza {
  cantidad: number;
  fueraPorMoneda: number;
  /** El mes ya está sembrado: no se generan pólizas y el indicador muestra 0. */
  mesSembrado: boolean;
  /** Por qué no se puede generar aunque el mes lo admita; `null` si se puede. */
  aviso: string | null;
}

/** Lo que muestra el indicador mientras cargan los datos: nada que generar. */
export const SIN_OPERACIONES: OperacionesSinPoliza = {
  cantidad: 0,
  fueraPorMoneda: 0,
  mesSembrado: false,
  aviso: null,
};

/**
 * Lo que "Generar pólizas del mes" crearía (decisión 11). `polizasTodas` son
 * las de todas las sucursales. En un mes sembrado es cero. Si al catálogo le
 * falta una cuenta de sistema devuelve el aviso en vez de lanzar: se llama
 * al pintar la pantalla.
 */
export function operacionesSinPoliza(
  datos: {
    cuentasPorCobrar: readonly CuentaPorCobrar[];
    cuentasPorPagar: readonly CuentaPorPagar[];
    pagos: readonly Pago[];
    categorias: readonly Categoria[];
    cuentas: readonly CuentaContable[];
    polizasTodas: readonly Poliza[];
  },
  mes: string,
  hoy: FechaISO,
): OperacionesSinPoliza {
  if (!esMesGenerable(mes, datos.polizasTodas, hoy)) {
    return { ...SIN_OPERACIONES, mesSembrado: mes <= mesDe(hoy) };
  }
  if (faltaCuentaDeSistema(datos.cuentas)) {
    return { ...SIN_OPERACIONES, aviso: AVISO_FALTA_CUENTA_DE_SISTEMA };
  }
  const { polizas, fueraPorMoneda } = polizasPorGenerar(
    datos.cuentasPorCobrar,
    datos.cuentasPorPagar,
    datos.pagos,
    datos.categorias,
    datos.cuentas,
    datos.polizasTodas,
    mes,
  );
  return { cantidad: polizas.length, fueraPorMoneda, mesSembrado: false, aviso: null };
}

/** Pólizas aplicadas y borradores del mes. */
export function kpisDelMes(
  polizas: readonly Poliza[],
  mes: string,
): { aplicadas: number; borradores: number } {
  const delMes = polizas.filter((poliza) => mesDe(poliza.fecha) === mes);
  return {
    aplicadas: delMes.filter((poliza) => poliza.estado === "APLICADA").length,
    borradores: delMes.filter((poliza) => poliza.estado === "BORRADOR").length,
  };
}

/** Meses que se pueden generar, del más reciente al más antiguo, dentro de los últimos `cuantos`. */
export function mesesGenerables(
  polizasTodas: readonly Poliza[],
  hoy: FechaISO,
  cuantos = 12,
): string[] {
  return Array.from({ length: cuantos }, (_, indice) =>
    mesDe(sumarMeses(hoy, -indice)),
  ).filter((mes) => esMesGenerable(mes, polizasTodas, hoy));
}

/** Meses con pólizas más el mes en curso, del más reciente al más antiguo. */
export function mesesConPolizas(polizas: readonly Poliza[], hoy: FechaISO): string[] {
  const meses = new Set([mesDe(hoy), ...polizas.map((poliza) => mesDe(poliza.fecha))]);
  return [...meses].sort().reverse();
}

/** Cuentas que el editor ofrece: activas y afectables, por código. */
export function cuentasAfectables(cuentas: readonly CuentaContable[]): CuentaContable[] {
  return cuentas
    .filter((cuenta) => cuenta.activa && esAfectable(cuenta, cuentas))
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "es-MX", { numeric: true }));
}
