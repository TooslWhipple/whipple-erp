import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { semillaDeTexto } from "@/nucleo/prng";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Liga de pago simulada (decisión 7 del sub-plan 07): pertenece a una cuenta
 * por cobrar, es por su saldo, vence a los 7 días y lleva un token. Su estado
 * no se guarda: se deriva de la liga y del saldo actual de la cuenta.
 */

export type EstadoLiga = "ACTIVA" | "PAGADA" | "VENCIDA" | "CANCELADA" | "SIN_SALDO";

export interface LigaDePago extends EntidadDeSucursal {
  cuentaId: string;
  clienteId: string;
  monto: number;
  token: string;
  vence: FechaISO;
  cancelada: boolean;
  /** El depósito que la pagó. */
  depositoId?: string;
  enviadaEn?: MomentoISO;
}

export const DIAS_VIGENCIA_LIGA = 7;

/** Dominio simulado de las ligas: no hay ruta pública (fuera de alcance). */
export const DOMINIO_LIGAS = "https://pagos.grupodemo.mx/liga";

export const ETIQUETA_ESTADO_LIGA: Record<EstadoLiga, string> = {
  ACTIVA: "Activa",
  PAGADA: "Pagada",
  VENCIDA: "Vencida",
  CANCELADA: "Cancelada",
  SIN_SALDO: "Sin saldo",
};

export const TONO_ESTADO_LIGA: Record<EstadoLiga, TonoChip> = {
  ACTIVA: "azul",
  PAGADA: "verde",
  VENCIDA: "rojo",
  CANCELADA: "neutro",
  SIN_SALDO: "ambar",
};

/**
 * Pagada si un depósito la pagó; si no, cancelada; si la cuenta ya no debe
 * nada, sin saldo; vencida si `vence` es anterior a hoy; si no, activa.
 */
export function estadoDeLiga(
  liga: Pick<LigaDePago, "vence" | "cancelada" | "depositoId">,
  hoy: FechaISO,
  saldoDeCuenta: number,
): EstadoLiga {
  if (liga.depositoId !== undefined) return "PAGADA";
  if (liga.cancelada) return "CANCELADA";
  if (redondearCentavos(saldoDeCuenta) <= 0) return "SIN_SALDO";
  if (liga.vence < hoy) return "VENCIDA";
  return "ACTIVA";
}

/** Solo una liga activa se puede pagar. */
export function esLigaPagable(
  liga: Pick<LigaDePago, "vence" | "cancelada" | "depositoId">,
  hoy: FechaISO,
  saldoDeCuenta: number,
): boolean {
  return estadoDeLiga(liga, hoy, saldoDeCuenta) === "ACTIVA";
}

/**
 * Lo que cobra el pago de una liga: su monto, o el saldo de la cuenta si ya es
 * menor (un abono posterior a la emisión no se vuelve a cobrar).
 */
export function montoAPagarDeLiga(
  liga: Pick<LigaDePago, "monto">,
  saldoDeCuenta: number,
): number {
  return Math.min(liga.monto, saldoDeCuenta);
}

export function urlDeLiga(liga: Pick<LigaDePago, "token">): string {
  return `${DOMINIO_LIGAS}/${liga.token}`;
}

export function vencimientoDeLiga(hoy: FechaISO): FechaISO {
  return sumarDias(hoy, DIAS_VIGENCIA_LIGA);
}

/** Token de 12 caracteres, determinista a partir de la cuenta y del momento en que se crea. */
export function tokenDeLiga(cuentaId: string, momento: MomentoISO): string {
  const parte = (texto: string) =>
    semillaDeTexto(texto).toString(36).padStart(7, "0").slice(-6);
  return `${parte(`${cuentaId}|${momento}`)}${parte(`${momento}|${cuentaId}|liga`)}`;
}
