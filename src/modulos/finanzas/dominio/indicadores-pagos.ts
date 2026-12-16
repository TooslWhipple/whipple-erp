import type { SeveridadAlerta } from "@/nucleo/alertas/tipos";
import { sumar } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { METODOS_AUTOMATICOS, type DepositoBancario } from "./conciliacion";

/* Indicadores de la conciliación bancaria (decisión 11 del sub-plan 07). */

/** Días hacia atrás que miden los indicadores, hoy incluido. */
export const VENTANA_INDICADORES_DIAS = 30;

/** Un depósito sin identificar con estos días o más ya avisa. */
export const DIAS_ATENCION_SIN_IDENTIFICAR = 2;

/** Y con estos días o más, el aviso es urgente. */
export const DIAS_URGENCIA_SIN_IDENTIFICAR = 5;

const MILISEGUNDOS_POR_MINUTO = 60_000;

export interface IndicadoresConciliacion {
  recibidos: number;
  /** Aplicados por liga, CLABE, referencia o monto, sobre los recibidos (0 a 1). */
  porcentajeAutomatico: number;
  sinIdentificar: number;
  montoSinIdentificar: number;
  /** Minutos medios de la recepción a la aplicación; cero sin aplicados. */
  minutosMediosDeAplicacion: number;
}

type DepositoParaIndicadores = Pick<
  DepositoBancario,
  | "fechaOperacion"
  | "estado"
  | "metodoIdentificacion"
  | "monto"
  | "recibidoEn"
  | "aplicadoEn"
>;

function dentroDeVentana(fecha: FechaISO, hoy: FechaISO): boolean {
  const dias = diasEntre(fecha, hoy);
  return dias >= 0 && dias < VENTANA_INDICADORES_DIAS;
}

export function indicadoresDeConciliacion(
  depositos: readonly DepositoParaIndicadores[],
  hoy: FechaISO,
): IndicadoresConciliacion {
  const recientes = depositos.filter((deposito) =>
    dentroDeVentana(deposito.fechaOperacion, hoy),
  );
  const aplicados = recientes.filter((deposito) => deposito.estado === "APLICADO");
  const automaticos = aplicados.filter(
    (deposito) =>
      deposito.metodoIdentificacion !== undefined &&
      METODOS_AUTOMATICOS.includes(deposito.metodoIdentificacion),
  );
  const sinIdentificar = recientes.filter(
    (deposito) => deposito.estado === "SIN_IDENTIFICAR",
  );
  const minutos = aplicados.flatMap((deposito) =>
    deposito.aplicadoEn === undefined
      ? []
      : [
          (Date.parse(deposito.aplicadoEn) - Date.parse(deposito.recibidoEn)) /
            MILISEGUNDOS_POR_MINUTO,
        ],
  );
  return {
    recibidos: recientes.length,
    porcentajeAutomatico:
      recientes.length === 0 ? 0 : automaticos.length / recientes.length,
    sinIdentificar: sinIdentificar.length,
    montoSinIdentificar: sumar(sinIdentificar.map((deposito) => deposito.monto)),
    minutosMediosDeAplicacion:
      minutos.length === 0
        ? 0
        : Math.round(minutos.reduce((total, valor) => total + valor, 0) / minutos.length),
  };
}

export interface DepositoAntiguo<T> {
  deposito: T;
  dias: number;
  severidad: SeveridadAlerta;
}

/**
 * Depósitos sin identificar con `dias` o más desde su operación: ATENCION, y
 * URGENTE desde `DIAS_URGENCIA_SIN_IDENTIFICAR`.
 */
export function depositosSinIdentificarAntiguos<
  T extends Pick<DepositoBancario, "estado" | "fechaOperacion">,
>(
  depositos: readonly T[],
  hoy: FechaISO,
  dias: number = DIAS_ATENCION_SIN_IDENTIFICAR,
): DepositoAntiguo<T>[] {
  return depositos.flatMap((deposito) => {
    if (deposito.estado !== "SIN_IDENTIFICAR") return [];
    const antiguedad = diasEntre(deposito.fechaOperacion, hoy);
    if (antiguedad < dias) return [];
    return [
      {
        deposito,
        dias: antiguedad,
        severidad:
          antiguedad >= DIAS_URGENCIA_SIN_IDENTIFICAR
            ? ("URGENTE" as const)
            : ("ATENCION" as const),
      },
    ];
  });
}
