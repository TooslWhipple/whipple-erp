import type { TonoChip } from "@/components/shared";
import type { Proveedor } from "@/modulos/catalogos";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  OBRA_COMPLETA,
  acumuladoValidado,
  alertasObra,
  curvaS,
  avancePlaneadoProyecto,
  indicadoresContrato,
  indicadoresObra,
  montoContrato,
  presupuestoProyecto,
  semaforoDeIndice,
  semaforoDeObra,
  type AlertaObra,
  type IndicadoresContrato,
  type IndicadoresObra,
  type PuntoCurvaS,
} from "../dominio/obra";
import type {
  ConceptoObra,
  ContratoObra,
  CorteSemanal,
  EstimacionObra,
  Semaforo,
} from "../dominio/tipos";

/** Tono de un indicador de la franja (el de `KpiCard`). */
export type TonoIndicador = "neutro" | "positivo" | "alerta" | "peligro";

const TONO_KPI_SEMAFORO: Readonly<Record<Semaforo, TonoIndicador>> = {
  VERDE: "positivo",
  AMARILLO: "alerta",
  ROJO: "peligro",
};

/** Tono de un KPI según el semáforo de su índice (SPI o CPI). */
export function tonoDeIndice(indice: number | null): TonoIndicador {
  const semaforo = semaforoDeIndice(indice);
  return semaforo === null ? "neutro" : TONO_KPI_SEMAFORO[semaforo];
}

export interface KpisExpediente {
  /** Suma de los contratos de obra (BAC). */
  presupuesto: number;
  contratos: number;
  /** Fracciones 0-1 a la fecha. */
  avancePlaneado: number;
  avanceFisico: number | null;
  spi: number | null;
  cpi: number | null;
  semaforo: Semaforo | null;
  alertas: number;
}

/** Indicadores del encabezado del expediente a `hoy`. */
export function kpisExpediente(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): KpisExpediente {
  const indicadores = indicadoresObra(contratos, cortes, estimaciones, hoy);
  return {
    presupuesto: presupuestoProyecto(contratos),
    contratos: contratos.length,
    avancePlaneado: avancePlaneadoProyecto(contratos, hoy),
    avanceFisico: indicadores?.avanceFisico ?? null,
    spi: indicadores?.spi ?? null,
    cpi: indicadores?.cpi ?? null,
    semaforo: semaforoDeObra(indicadores),
    alertas: alertasObra(contratos, cortes, estimaciones, hoy).length,
  };
}

/** Cuándo se ve una pestaña del expediente (decisión 8). */
export type ReglaVisibilidad = "siempre" | "financiero" | "con-contratos";

export function visibilidadPestana(
  regla: ReglaVisibilidad,
  contexto: { hayContratos: boolean; puedeVerFinanzas: boolean },
): boolean {
  switch (regla) {
    case "siempre":
      return true;
    case "financiero":
      return contexto.puedeVerFinanzas;
    case "con-contratos":
      return contexto.hayContratos;
  }
}

/** Nombre de un usuario o proveedor por su id, con un texto si ya no existe. */
export function nombreDe(
  padron: readonly { id: string; nombre: string }[],
  id: string | undefined,
): string {
  if (id === undefined) return "—";
  return padron.find((p) => p.id === id)?.nombre ?? "No encontrado";
}

// --- contratos ------------------------------------------------------------

/** Estado de un contrato, derivado de las fechas y del avance físico. */
export type EstadoContrato = "POR_INICIAR" | "EN_EJECUCION" | "TERMINADO";

export const ETIQUETA_ESTADO_CONTRATO: Readonly<Record<EstadoContrato, string>> = {
  POR_INICIAR: "Por iniciar",
  EN_EJECUCION: "En ejecución",
  TERMINADO: "Terminado",
};

export const TONO_ESTADO_CONTRATO: Readonly<Record<EstadoContrato, TonoChip>> = {
  POR_INICIAR: "neutro",
  EN_EJECUCION: "azul",
  TERMINADO: "verde",
};

export interface FilaContrato extends IndicadoresContrato {
  contratista: string;
  monto: number;
  /** Importe del anticipo: monto por su porcentaje. */
  anticipo: number;
  estado: EstadoContrato;
}

/** Contratos con su contratista, importes, avance y estado, por fecha de inicio. */
export function filasContratos(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  proveedores: readonly Pick<Proveedor, "id" | "nombre">[],
  hoy: FechaISO,
): FilaContrato[] {
  return [...contratos]
    .sort(
      (a, b) =>
        a.inicioPlan.localeCompare(b.inicioPlan) || a.folio.localeCompare(b.folio),
    )
    .map((contrato) => {
      const indicadores = indicadoresContrato(contrato, cortes, estimaciones, hoy);
      const monto = montoContrato(contrato);
      const estado: EstadoContrato =
        hoy < contrato.inicioPlan
          ? "POR_INICIAR"
          : indicadores.avanceFisico >= OBRA_COMPLETA
            ? "TERMINADO"
            : "EN_EJECUCION";
      return {
        ...indicadores,
        contratista: nombreDe(proveedores, contrato.proveedorId),
        monto,
        anticipo: monto * contrato.anticipoPct,
        estado,
      };
    });
}

export interface FilaConcepto {
  concepto: ConceptoObra;
  importe: number;
  /** Volumen validado en cortes (todos, aunque su semana siga en curso). */
  ejecutado: number;
}

/** Conceptos de un contrato con su importe y el volumen ejecutado validado. */
export function conceptosDeContrato(
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
): FilaConcepto[] {
  const validado = acumuladoValidado(contrato.id, cortes);
  return contrato.conceptos.map((concepto) => ({
    concepto,
    importe: concepto.volumenContratado * concepto.precioUnitario,
    ejecutado: validado[concepto.id] ?? 0,
  }));
}

// --- valor ganado ---------------------------------------------------------

export interface FilaValorGanado extends IndicadoresContrato {
  semaforoSpi: Semaforo | null;
  semaforoCpi: Semaforo | null;
}

export interface ViewModelValorGanado {
  indicadores: IndicadoresObra;
  alertas: AlertaObra[];
  curva: PuntoCurvaS[];
  filas: FilaValorGanado[];
}

/** Todo lo que pinta la pestaña Valor ganado; `null` si el proyecto no tiene contratos. */
export function viewModelValorGanado(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): ViewModelValorGanado | null {
  const indicadores = indicadoresObra(contratos, cortes, estimaciones, hoy);
  if (!indicadores) return null;
  return {
    indicadores,
    alertas: alertasObra(contratos, cortes, estimaciones, hoy),
    curva: curvaS(contratos, cortes, estimaciones, hoy),
    filas: contratos
      .map((c) => indicadoresContrato(c, cortes, estimaciones, hoy))
      .sort((a, b) => a.contrato.inicioPlan.localeCompare(b.contrato.inicioPlan))
      .map((f) => ({
        ...f,
        semaforoSpi: semaforoDeIndice(f.spi),
        semaforoCpi: semaforoDeIndice(f.cpi),
      })),
  };
}

/**
 * Datos de la curva S para la gráfica: PV siempre y EV y AC hasta hoy. Donde
 * aún no hay dato se omite la clave en vez de pasar `null`.
 */
export function datosCurvaS(
  curva: readonly PuntoCurvaS[],
): Record<string, string | number>[] {
  return curva.map((punto) => ({
    fecha: formatFecha(punto.fecha),
    pv: punto.pv,
    ...(punto.ev === null ? {} : { ev: punto.ev }),
    ...(punto.ac === null ? {} : { ac: punto.ac }),
  }));
}
