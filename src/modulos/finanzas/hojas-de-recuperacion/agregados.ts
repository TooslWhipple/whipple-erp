import { normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  cuentasRecuperables,
  type EstadoHoja,
  type HojaDeRecuperacion,
} from "../dominio/hojas-recuperacion";
import type { CuentaPorCobrar } from "../dominio/tipos";

/*
 * Hojas de recuperación (captura p11-1): pestañas por estado, búsqueda por
 * folio, folio de la factura o concepto, y las cuentas elegibles para una
 * hoja nueva. Las canceladas solo salen en «Todas».
 */

export type PestanaHojas = "TODAS" | "PENDIENTES" | "PROGRAMADAS" | "RECUPERADAS";

export const PESTANAS_HOJAS: readonly PestanaHojas[] = [
  "TODAS",
  "PENDIENTES",
  "PROGRAMADAS",
  "RECUPERADAS",
];

export const ETIQUETA_PESTANA_HOJAS: Record<PestanaHojas, string> = {
  TODAS: "Todas",
  PENDIENTES: "Pendientes",
  PROGRAMADAS: "Programadas",
  RECUPERADAS: "Recuperadas",
};

const ESTADO_DE_PESTANA: Record<Exclude<PestanaHojas, "TODAS">, EstadoHoja> = {
  PENDIENTES: "PENDIENTE",
  PROGRAMADAS: "PROGRAMADA",
  RECUPERADAS: "RECUPERADA",
};

export interface FilaHoja {
  hoja: HojaDeRecuperacion;
  /** Folio de la factura (la cuenta por cobrar). */
  factura: string;
  cliente: string;
}

/** Una fila por hoja con su factura y cliente; la más reciente primero. */
export function filasDeHojas(
  hojas: readonly HojaDeRecuperacion[],
  cuentas: readonly CuentaPorCobrar[],
  nombres: ReadonlyMap<string, string>,
): FilaHoja[] {
  const folios = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta.folio]));
  return hojas
    .map((hoja) => ({
      hoja,
      factura: folios.get(hoja.cuentaId) ?? hoja.cuentaId,
      cliente: nombres.get(hoja.clienteId) ?? hoja.clienteId,
    }))
    .sort(
      (a, b) =>
        b.hoja.creadoEn.localeCompare(a.hoja.creadoEn) ||
        b.hoja.folio.localeCompare(a.hoja.folio),
    );
}

export function filtrarHojas(
  filas: readonly FilaHoja[],
  pestana: PestanaHojas,
  busqueda: string,
): FilaHoja[] {
  const buscado = normalizarBusqueda(busqueda);
  return filas.filter(
    (fila) =>
      (pestana === "TODAS" || fila.hoja.estado === ESTADO_DE_PESTANA[pestana]) &&
      (buscado === "" ||
        [fila.hoja.folio, fila.factura, fila.hoja.concepto, fila.cliente].some((texto) =>
          normalizarBusqueda(texto).includes(buscado),
        )),
  );
}

export function conteoPorPestanaHoja(
  filas: readonly FilaHoja[],
  busqueda: string,
): Record<PestanaHojas, number> {
  const contar = (pestana: PestanaHojas) => filtrarHojas(filas, pestana, busqueda).length;
  return {
    TODAS: contar("TODAS"),
    PENDIENTES: contar("PENDIENTES"),
    PROGRAMADAS: contar("PROGRAMADAS"),
    RECUPERADAS: contar("RECUPERADAS"),
  };
}

/** Las cuentas que se ofrecen al crear una hoja: vencidas, con saldo y sin hoja abierta. */
export function cuentasElegibles(
  cuentas: readonly CuentaPorCobrar[],
  hojas: readonly HojaDeRecuperacion[],
  hoy: FechaISO,
): CuentaPorCobrar[] {
  return cuentasRecuperables(cuentas, hojas, hoy);
}
