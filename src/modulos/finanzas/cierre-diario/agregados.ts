import type { TonoChip } from "@/components/shared";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_ESTADO_CIERRE,
  TONO_ESTADO_CIERRE,
  diferenciaDeEfectivo,
  esCobroDeAsesor,
  esperadoPorMetodo,
  totalEsperado,
  type CierreDiario,
  type EsperadoPorMetodo,
  type EstadoCierre,
} from "../dominio/cierres";
import type { Pago } from "../dominio/tipos";

/* Lo que la pantalla Cierre diario calcula (sub-plan 07; diseño propio, por validar con Allan). */

export type EstadoTarjeta = "ABIERTO" | EstadoCierre;

export const ETIQUETA_ESTADO_TARJETA: Record<EstadoTarjeta, string> = {
  ABIERTO: "Abierto",
  ...ETIQUETA_ESTADO_CIERRE,
};

export const TONO_ESTADO_TARJETA: Record<EstadoTarjeta, TonoChip> = {
  ABIERTO: "ambar",
  ...TONO_ESTADO_CIERRE,
};

export interface TarjetaDeAsesor {
  asesorId: string;
  nombre: string;
  esperado: EsperadoPorMetodo;
  total: number;
  cierre: CierreDiario | undefined;
  estado: EstadoTarjeta;
  /** Solo con cierre: lo que entregó y su diferencia contra el efectivo esperado. */
  efectivoEntregado: number | undefined;
  diferencia: number | undefined;
}

type PagoDelDia = Pick<Pago, "tipo" | "registradoPor" | "fecha" | "metodo" | "monto">;

/** Una tarjeta por asesor con cobros ese día (nunca el sistema); un día sin cobros no da tarjetas. */
export function tarjetasDelDia(
  pagos: readonly PagoDelDia[],
  cierres: readonly CierreDiario[],
  fecha: FechaISO,
  nombreUsuario: ReadonlyMap<string, string>,
): TarjetaDeAsesor[] {
  const asesores = new Set(
    pagos
      .filter((pago) => esCobroDeAsesor(pago) && pago.fecha === fecha)
      .map((pago) => pago.registradoPor),
  );
  return [...asesores]
    .map((asesorId): TarjetaDeAsesor => {
      const esperado = esperadoPorMetodo(pagos, asesorId, fecha);
      const cierre = cierres.find((c) => c.asesorId === asesorId && c.fecha === fecha);
      return {
        asesorId,
        nombre: nombreUsuario.get(asesorId) ?? asesorId,
        esperado,
        total: totalEsperado(esperado),
        cierre,
        estado: cierre?.estado ?? "ABIERTO",
        efectivoEntregado: cierre?.efectivoEntregado,
        diferencia: cierre
          ? diferenciaDeEfectivo(esperado, cierre.efectivoEntregado)
          : undefined,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export interface FiltrosCierres {
  asesorId?: string;
  estado?: EstadoCierre;
}

/** Los cierres de la tabla, del más reciente al más antiguo. */
export function filtrarCierres(
  cierres: readonly CierreDiario[],
  filtros: FiltrosCierres,
): CierreDiario[] {
  return cierres
    .filter(
      (cierre) =>
        (filtros.asesorId === undefined || cierre.asesorId === filtros.asesorId) &&
        (filtros.estado === undefined || cierre.estado === filtros.estado),
    )
    .sort(
      (a, b) => b.fecha.localeCompare(a.fecha) || a.asesorId.localeCompare(b.asesorId),
    );
}

export type TonoDiferencia = Extract<TonoChip, "rojo" | "ambar" | "verde">;

/** Clase de texto de cada tono de diferencia. */
export const COLOR_DIFERENCIA: Record<TonoDiferencia, string> = {
  rojo: "text-peligro",
  ambar: "text-atencion",
  verde: "text-exito",
};

/** Tono de una diferencia de efectivo: faltante en rojo, sobrante en ámbar, exacta en verde. */
export function tonoDeDiferencia(diferencia: number): TonoDiferencia {
  if (diferencia < 0) return "rojo";
  if (diferencia > 0) return "ambar";
  return "verde";
}
