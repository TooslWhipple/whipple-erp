import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

import { estadoDeCuenta } from "./cuentas";
import type { CuentaPorCobrar } from "./tipos";

/*
 * Hojas de recuperación (decisión 20 del sub-plan 09 del catálogo 88), con la
 * lógica de FolySoft (`recovery-sheet`): mercancía que se va a recoger o un
 * saldo vencido que se va a cobrar. La parte de saldo es diseño propio, por
 * validar con Allan. Recuperar mercancía no mueve inventario.
 */

export type TipoHoja = "MERCANCIA" | "SALDO";
export type OrigenHoja = "COBRANZA" | "ATENCION_AL_CLIENTE";
export type EstadoHoja = "PENDIENTE" | "PROGRAMADA" | "RECUPERADA" | "CANCELADA";
export type CondicionRecibida = "BUEN_ESTADO" | "DANADA" | "NO_FUNCIONA";

export interface HojaDeRecuperacion extends EntidadDeSucursal {
  /** `HR-AAAA-NNNN`. */
  folio: string;
  tipo: TipoHoja;
  origen: OrigenHoja;
  cuentaId: string;
  clienteId: string;
  /** El artículo que se recoge, o el concepto del saldo. Se escribe a mano. */
  concepto: string;
  /** Lo que se espera recuperar: el valor del artículo o el saldo. */
  monto: number;
  estado: EstadoHoja;
  fechaProgramada?: FechaISO;
  responsable?: string;
  condicion?: CondicionRecibida;
  montoRecuperado?: number;
  /** El cobro que registró la recuperación de un saldo. */
  pagoId?: string;
  recuperadaEn?: FechaISO;
  motivoCancelacion?: string;
}

export const ETIQUETA_TIPO_HOJA: Record<TipoHoja, string> = {
  MERCANCIA: "Mercancía",
  SALDO: "Saldo",
};

export const ETIQUETA_ORIGEN_HOJA: Record<OrigenHoja, string> = {
  COBRANZA: "Cobranza",
  ATENCION_AL_CLIENTE: "Atención al cliente",
};

export const ETIQUETA_ESTADO_HOJA: Record<EstadoHoja, string> = {
  PENDIENTE: "Pendiente",
  PROGRAMADA: "Programada",
  RECUPERADA: "Recuperada",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_HOJA: Record<EstadoHoja, TonoChip> = {
  PENDIENTE: "ambar",
  PROGRAMADA: "azul",
  RECUPERADA: "verde",
  CANCELADA: "neutro",
};

export const CONDICIONES_RECIBIDAS: readonly CondicionRecibida[] = [
  "BUEN_ESTADO",
  "DANADA",
  "NO_FUNCIONA",
];

export const ETIQUETA_CONDICION: Record<CondicionRecibida, string> = {
  BUEN_ESTADO: "Buen estado",
  DANADA: "Dañada",
  NO_FUNCIONA: "No funciona",
};

const TRANSICIONES: Record<EstadoHoja, readonly EstadoHoja[]> = {
  PENDIENTE: ["PROGRAMADA", "RECUPERADA", "CANCELADA"],
  PROGRAMADA: ["PROGRAMADA", "RECUPERADA", "CANCELADA"],
  RECUPERADA: [],
  CANCELADA: [],
};

/** Pendiente o programada pasa a programada, recuperada o cancelada; una cerrada no cambia. */
export function transicionHojaValida(de: EstadoHoja, a: EstadoHoja): boolean {
  return TRANSICIONES[de].includes(a);
}

/** Una hoja abierta impide abrir otra sobre la misma cuenta. */
export function hojaAbierta(hoja: Pick<HojaDeRecuperacion, "estado">): boolean {
  return hoja.estado === "PENDIENTE" || hoja.estado === "PROGRAMADA";
}

/** Cuentas que pueden tener una hoja nueva: vencidas, en MXN, con saldo y sin hoja abierta. */
export function cuentasRecuperables(
  cuentas: readonly CuentaPorCobrar[],
  hojas: readonly HojaDeRecuperacion[],
  hoy: FechaISO,
): CuentaPorCobrar[] {
  const conHoja = new Set(hojas.filter(hojaAbierta).map((hoja) => hoja.cuentaId));
  return cuentas.filter(
    (cuenta) =>
      cuenta.moneda === "MXN" &&
      estadoDeCuenta(cuenta, hoy) === "VENCIDA" &&
      !conHoja.has(cuenta.id),
  );
}

/**
 * Lo que falta para recuperar una hoja: la de mercancía pide la condición de
 * lo recibido; la de saldo, un monto mayor a cero y a lo más el saldo de la
 * cuenta. Vacío si se puede.
 */
export function faltantesDeRecuperacion(
  hoja: Pick<HojaDeRecuperacion, "tipo">,
  entrada: { condicion?: CondicionRecibida; monto?: number },
  saldoDeCuenta: number,
): string[] {
  if (hoja.tipo === "MERCANCIA") {
    return entrada.condicion ? [] : ["Indica en qué condición se recibió la mercancía."];
  }
  const monto = entrada.monto;
  if (monto === undefined || !Number.isFinite(monto) || monto <= 0) {
    return ["Escribe el monto recuperado; debe ser mayor que cero."];
  }
  if (redondearCentavos(monto) > redondearCentavos(saldoDeCuenta)) {
    return ["El monto recuperado no puede pasar del saldo de la cuenta."];
  }
  return [];
}
