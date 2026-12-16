import type { TonoChip } from "@/components/shared";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import { METODOS_PAGO } from "./cuentas";
import type { MetodoPago, Pago } from "./tipos";

/*
 * Cierre diario del asesor (sub-plan 07, decisión 16; diseño propio, por
 * validar con Allan). «Asesor» es quien registra cobros (`Pago.registradoPor`).
 * Un cierre por asesor y día: lo esperado por método, el efectivo que entrega
 * y su diferencia. Un día cerrado no admite cobros nuevos ni anulaciones de
 * ese asesor. Los cobros del usuario `sistema` (la conciliación) no cuentan.
 */

export type EstadoCierre = "CERRADO" | "DEPOSITADO";

export type EsperadoPorMetodo = Record<MetodoPago, number>;

interface CierreBase extends EntidadDeSucursal {
  asesorId: string;
  fecha: FechaISO;
  esperado: EsperadoPorMetodo;
  efectivoEntregado: number;
  /** Efectivo entregado − efectivo esperado: negativa si faltó. */
  diferencia: number;
  cerradoPor: string;
  cerradoEn: MomentoISO;
  notas?: string;
}

/** Un cierre `DEPOSITADO` lleva siempre el banco y el movimiento de su depósito. */
export type CierreDiario =
  | (CierreBase & { estado: "CERRADO" })
  | (CierreBase & {
      estado: "DEPOSITADO";
      cuentaBancariaId: string;
      movimientoId: string;
      depositadoEn: MomentoISO;
    });

export const ETIQUETA_ESTADO_CIERRE: Record<EstadoCierre, string> = {
  CERRADO: "Cerrado",
  DEPOSITADO: "Depositado",
};

export const TONO_ESTADO_CIERRE: Record<EstadoCierre, TonoChip> = {
  CERRADO: "azul",
  DEPOSITADO: "verde",
};

/** Días hacia atrás que revisa la alerta de cierres pendientes. */
export const DIAS_CIERRES_PENDIENTES = 7;

export type Permiso = { puede: true } | { puede: false; motivo: string };

function sinMetodos(): EsperadoPorMetodo {
  return Object.fromEntries(
    METODOS_PAGO.map((metodo) => [metodo, 0]),
  ) as EsperadoPorMetodo;
}

/** Un cobro de un asesor (nunca del sistema ni un pago a proveedor). */
export function esCobroDeAsesor(pago: Pick<Pago, "tipo" | "registradoPor">): boolean {
  return pago.tipo === "COBRO" && pago.registradoPor !== USUARIO_SISTEMA;
}

/** Lo cobrado por el asesor ese día, por método. */
export function esperadoPorMetodo(
  pagos: readonly Pick<Pago, "tipo" | "registradoPor" | "fecha" | "metodo" | "monto">[],
  asesorId: string,
  fecha: FechaISO,
): EsperadoPorMetodo {
  const esperado = sinMetodos();
  for (const pago of pagos) {
    if (
      esCobroDeAsesor(pago) &&
      pago.registradoPor === asesorId &&
      pago.fecha === fecha
    ) {
      esperado[pago.metodo] = redondearCentavos(esperado[pago.metodo] + pago.monto);
    }
  }
  return esperado;
}

export function totalEsperado(esperado: EsperadoPorMetodo): number {
  return sumar(Object.values(esperado));
}

export function diferenciaDeEfectivo(
  esperado: Pick<EsperadoPorMetodo, "EFECTIVO">,
  entregado: number,
): number {
  return redondearCentavos(entregado - esperado.EFECTIVO);
}

export function diaCerrado(
  cierres: readonly Pick<CierreDiario, "asesorId" | "fecha">[],
  asesorId: string,
  fecha: FechaISO,
): boolean {
  return cierres.some((cierre) => cierre.asesorId === asesorId && cierre.fecha === fecha);
}

/** Un cierre por asesor y día, nunca de un día futuro ni de un día sin cobros. */
export function puedeCerrar(
  cierres: readonly Pick<CierreDiario, "asesorId" | "fecha">[],
  asesorId: string,
  fecha: FechaISO,
  hoy: FechaISO,
  esperado: EsperadoPorMetodo,
): Permiso {
  if (fecha > hoy) {
    return { puede: false, motivo: "No se cierra un día que todavía no llega." };
  }
  if (diaCerrado(cierres, asesorId, fecha)) {
    return { puede: false, motivo: "Ese día ya está cerrado." };
  }
  if (totalEsperado(esperado) <= 0) {
    return { puede: false, motivo: "Ese día no hay cobros que cerrar." };
  }
  return { puede: true };
}

/** Solo un cierre `CERRADO`, y nunca lo reabre su propio asesor. */
export function puedeReabrir(
  cierre: Pick<CierreDiario, "estado" | "asesorId">,
  usuarioId: string,
): Permiso {
  if (cierre.estado !== "CERRADO") {
    return { puede: false, motivo: "Un cierre ya depositado no se reabre." };
  }
  if (cierre.asesorId === usuarioId) {
    return { puede: false, motivo: "Tu propio cierre lo reabre otra persona." };
  }
  return { puede: true };
}

/** Solo un cierre `CERRADO` con efectivo entregado se integra al banco. */
export function puedeIntegrar(
  cierre: Pick<CierreDiario, "estado" | "efectivoEntregado">,
): Permiso {
  if (cierre.estado !== "CERRADO") {
    return { puede: false, motivo: "El cierre ya se depositó." };
  }
  if (cierre.efectivoEntregado <= 0) {
    return { puede: false, motivo: "No hay efectivo que depositar." };
  }
  return { puede: true };
}

export interface CierrePendiente {
  asesorId: string;
  fecha: FechaISO;
  sucursalId: string;
}

/**
 * Asesor y día de los `dias` anteriores a hoy con cobros y sin cierre. Un
 * cobro del sistema no cuenta. Del más reciente al más antiguo.
 */
export function cierresPendientes(
  pagos: readonly Pick<Pago, "tipo" | "registradoPor" | "fecha" | "sucursalId">[],
  cierres: readonly Pick<CierreDiario, "asesorId" | "fecha">[],
  hoy: FechaISO,
  dias: number = DIAS_CIERRES_PENDIENTES,
): CierrePendiente[] {
  const desde = sumarDias(hoy, -dias);
  const pendientes = new Map<string, CierrePendiente>();
  for (const pago of pagos) {
    if (!esCobroDeAsesor(pago) || pago.fecha < desde || diasEntre(pago.fecha, hoy) < 1) {
      continue;
    }
    if (diaCerrado(cierres, pago.registradoPor, pago.fecha)) continue;
    const clave = `${pago.registradoPor}|${pago.fecha}`;
    if (!pendientes.has(clave)) {
      pendientes.set(clave, {
        asesorId: pago.registradoPor,
        fecha: pago.fecha,
        sucursalId: pago.sucursalId,
      });
    }
  }
  return [...pendientes.values()].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || a.asesorId.localeCompare(b.asesorId),
  );
}
