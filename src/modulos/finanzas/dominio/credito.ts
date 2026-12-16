import type { TonoChip } from "@/components/shared";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import { kpisCartera } from "./cartera";
import { estadoDeCuenta } from "./cuentas";
import type { CuentaPorCobrar } from "./tipos";

/*
 * Línea de crédito por cliente (decisiones 16, 17 y 19 del sub-plan 09 del
 * catálogo 88). Es de la empresa, no de sucursal: lo usado es el saldo de las
 * cuentas por cobrar en MXN de todas las sucursales. La fórmula del medidor,
 * (límite − usado) / límite, es diseño propio, por validar con Allan.
 */

export type EstadoLinea = "ACTIVA" | "SUSPENDIDA";

/** Una por cliente; sin `sucursalId`. */
export interface LineaDeCredito extends Entidad {
  clienteId: string;
  limite: number;
  plazoDias: number;
  estado: EstadoLinea;
  vigenteDesde: FechaISO;
  /** La solicitud aceptada que la creó o la amplió. */
  solicitudId?: string;
}

export type SemaforoDeCredito =
  "SIN_LINEA" | "AL_CORRIENTE" | "CON_VENCIDO" | "REBASADA" | "SUSPENDIDA";

export interface ResumenDeCredito {
  clienteId: string;
  linea?: LineaDeCredito;
  /** Cartera en MXN, con o sin línea. */
  saldo: number;
  vencido: number;
  usado: number;
  /** Solo con línea. */
  disponible?: number;
  /** Solo con línea: fracción de 0 a 1. */
  porcentajeDisponible?: number;
  proximoVencimiento?: FechaISO;
  semaforo: SemaforoDeCredito;
}

export const ETIQUETA_ESTADO_LINEA: Record<EstadoLinea, string> = {
  ACTIVA: "Activa",
  SUSPENDIDA: "Suspendida",
};

export const ETIQUETA_SEMAFORO: Record<SemaforoDeCredito, string> = {
  SIN_LINEA: "Sin línea",
  AL_CORRIENTE: "Al corriente",
  CON_VENCIDO: "Con vencido",
  REBASADA: "Rebasada",
  SUSPENDIDA: "Suspendida",
};

export const TONO_SEMAFORO: Record<SemaforoDeCredito, TonoChip> = {
  SIN_LINEA: "neutro",
  AL_CORRIENTE: "verde",
  CON_VENCIDO: "ambar",
  REBASADA: "rojo",
  SUSPENDIDA: "neutro",
};

export const SEMAFOROS: readonly SemaforoDeCredito[] = [
  "AL_CORRIENTE",
  "CON_VENCIDO",
  "REBASADA",
  "SUSPENDIDA",
  "SIN_LINEA",
];

/** Tipo de la autorización que pide el candado de crédito en ventas. */
export const TIPO_EXCEPCION_DE_CREDITO = "finanzas.excepcion-de-credito" as const;

/** Días que una excepción autorizada deja margen sobre el límite (decisión 17). */
export const DIAS_DE_EXCEPCION = 7;

export interface CarteraEnPesos {
  saldo: number;
  vencido: number;
  proximoVencimiento?: FechaISO;
}

/**
 * La cartera en MXN de unas cuentas: saldo y vencido salen de `kpisCartera`
 * (no canceladas, en MXN y con saldo); el próximo vencimiento es el más
 * cercano de las que aún no vencen (pendientes o parciales).
 */
export function carteraEnPesos(
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): CarteraEnPesos {
  const { saldo, vencido } = kpisCartera(cuentas, hoy);
  const proximoVencimiento = cuentas
    .filter((cuenta) => {
      const estado = estadoDeCuenta(cuenta, hoy);
      return cuenta.moneda === "MXN" && (estado === "PENDIENTE" || estado === "PARCIAL");
    })
    .map((cuenta) => cuenta.fechaVencimiento)
    .filter((fecha): fecha is FechaISO => fecha !== undefined)
    .sort()[0];
  return { saldo, vencido, ...(proximoVencimiento ? { proximoVencimiento } : {}) };
}

function cuentasDelCliente(
  cuentas: readonly CuentaPorCobrar[],
  clienteId: string,
): CuentaPorCobrar[] {
  return cuentas.filter((cuenta) => cuenta.clienteId === clienteId);
}

/**
 * Lo usado de la línea: el saldo en MXN de las cuentas no canceladas del
 * cliente, de todas las sucursales (el saldo de `kpisCartera`).
 */
export function usoDeLinea(
  cuentas: readonly CuentaPorCobrar[],
  clienteId: string,
  hoy: FechaISO,
): number {
  return kpisCartera(cuentasDelCliente(cuentas, clienteId), hoy).saldo;
}

/** El límite que vale para vender: una línea suspendida vale cero. */
export function limiteEfectivo(linea: Pick<LineaDeCredito, "limite" | "estado">): number {
  return linea.estado === "SUSPENDIDA" ? 0 : linea.limite;
}

/**
 * El resumen de crédito del cliente: su cartera (saldo, vencido y próximo
 * vencimiento) y, con línea, lo disponible, el porcentaje y el semáforo.
 */
export function resumenDeCredito(
  linea: LineaDeCredito | undefined,
  cuentas: readonly CuentaPorCobrar[],
  clienteId: string,
  hoy: FechaISO,
): ResumenDeCredito {
  const enPesos = carteraEnPesos(cuentasDelCliente(cuentas, clienteId), hoy);
  const { saldo, vencido } = enPesos;
  const cartera = { clienteId, ...enPesos, usado: saldo };
  if (!linea) {
    return { ...cartera, semaforo: "SIN_LINEA" };
  }
  const limite = limiteEfectivo(linea);
  const disponible = redondearCentavos(Math.max(0, limite - saldo));
  const semaforo: SemaforoDeCredito =
    linea.estado === "SUSPENDIDA"
      ? "SUSPENDIDA"
      : saldo > limite
        ? "REBASADA"
        : vencido > 0
          ? "CON_VENCIDO"
          : "AL_CORRIENTE";
  return {
    ...cartera,
    linea,
    disponible,
    porcentajeDisponible: limite > 0 ? disponible / limite : 0,
    semaforo,
  };
}

/** Cuándo se resolvió una autorización: el último paso con fecha. */
function resueltaEn(autorizacion: Autorizacion): FechaISO | undefined {
  const momentos = autorizacion.pasos
    .map((paso) => paso.resueltoEn)
    .filter((momento): momento is string => momento !== undefined)
    .sort();
  return momentos.at(-1)?.slice(0, 10);
}

/**
 * El margen sobre el límite que deja una excepción de crédito: el importe de
 * la última autorización autorizada del cliente, si se resolvió hace
 * `DIAS_DE_EXCEPCION` días o menos; si no, cero. El margen es del cliente, no
 * de un pedido.
 */
export function margenAutorizado(
  autorizaciones: readonly Autorizacion[],
  clienteId: string,
  hoy: FechaISO,
): number {
  const ultima = autorizaciones
    .filter(
      (autorizacion) =>
        autorizacion.tipo === TIPO_EXCEPCION_DE_CREDITO &&
        autorizacion.origen.id === clienteId &&
        autorizacion.estado === "AUTORIZADA",
    )
    .map((autorizacion) => ({ autorizacion, fecha: resueltaEn(autorizacion) }))
    .filter(
      (fila): fila is { autorizacion: Autorizacion; fecha: FechaISO } =>
        fila.fecha !== undefined,
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  if (!ultima) return 0;
  const dias = diasEntre(ultima.fecha, hoy);
  return dias >= 0 && dias <= DIAS_DE_EXCEPCION ? (ultima.autorizacion.importe ?? 0) : 0;
}

export interface EvaluacionDeVenta {
  permitido: boolean;
  /** Lo que la venta rebasa del límite más el margen; cero si cabe. */
  excedente: number;
  /** Lo que queda de la línea antes de la venta. */
  disponible: number;
}

/**
 * ¿Cabe la venta en la línea? Una línea suspendida tiene límite cero: toda
 * venta a crédito la rebasa. El margen de una excepción autorizada se suma
 * al límite.
 */
export function evaluarVentaACredito(
  linea: Pick<LineaDeCredito, "limite" | "estado">,
  usado: number,
  total: number,
  margen: number,
): EvaluacionDeVenta {
  const limite = limiteEfectivo(linea);
  const excedente = redondearCentavos(Math.max(0, usado + total - limite - margen));
  return {
    permitido: excedente === 0,
    excedente,
    disponible: redondearCentavos(Math.max(0, limite - usado)),
  };
}

/** Adónde lleva el estado de cuenta de un cliente: el panel de Crédito y estado de cuenta. */
export function rutaDeEstadoDeCuenta(clienteId: string): string {
  return `/finanzas/credito?cliente=${clienteId}`;
}
