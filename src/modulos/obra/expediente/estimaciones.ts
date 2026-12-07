import type { EventoTimeline, TonoChip } from "@/components/shared";
import type { CuentaPorPagar } from "@/modulos/finanzas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  calcularImportes,
  importeBrutoEstimacion,
  tienePorEstimar,
  volumenPorEstimar,
  type ImportesEstimacion,
} from "../dominio/estimaciones";
import type {
  ConceptoObra,
  ContratoObra,
  CorteSemanal,
  EstadoEstimacion,
  EstimacionObra,
  VolumenCorte,
} from "../dominio/tipos";
import { nombreDe } from "./agregados";

/** Etiqueta y tono de cada estado de una estimación. */
export const ESTADO_ESTIMACION: Readonly<
  Record<EstadoEstimacion, { etiqueta: string; tono: TonoChip }>
> = {
  REGISTRADA: { etiqueta: "Registrada", tono: "morado" },
  VALIDADA_SUPERVISOR: { etiqueta: "Por autorizar", tono: "ambar" },
  AUTORIZADA_PMO: { etiqueta: "Autorizada", tono: "verde" },
  RECHAZADA: { etiqueta: "Rechazada", tono: "rojo" },
};

export type FiltroEstimaciones = "TODAS" | "POR_AUTORIZAR" | "AUTORIZADAS" | "RECHAZADAS";

const ESTADOS_DEL_FILTRO: Readonly<
  Record<FiltroEstimaciones, readonly EstadoEstimacion[] | null>
> = {
  TODAS: null,
  POR_AUTORIZAR: ["REGISTRADA", "VALIDADA_SUPERVISOR"],
  AUTORIZADAS: ["AUTORIZADA_PMO"],
  RECHAZADAS: ["RECHAZADA"],
};

export const OPCIONES_FILTRO_ESTIMACIONES: readonly {
  valor: FiltroEstimaciones;
  etiqueta: string;
}[] = [
  { valor: "TODAS", etiqueta: "Todas" },
  { valor: "POR_AUTORIZAR", etiqueta: "Por autorizar" },
  { valor: "AUTORIZADAS", etiqueta: "Autorizadas" },
  { valor: "RECHAZADAS", etiqueta: "Rechazadas" },
];

export function filtrarEstimaciones(
  estimaciones: readonly EstimacionObra[],
  filtro: FiltroEstimaciones,
): EstimacionObra[] {
  const estados = ESTADOS_DEL_FILTRO[filtro];
  return estados
    ? estimaciones.filter((e) => estados.includes(e.estado))
    : [...estimaciones];
}

export function conteoEstimaciones(
  estimaciones: readonly EstimacionObra[],
): Record<FiltroEstimaciones, number> {
  const contar = (filtro: FiltroEstimaciones) =>
    filtrarEstimaciones(estimaciones, filtro).length;
  return {
    TODAS: contar("TODAS"),
    POR_AUTORIZAR: contar("POR_AUTORIZAR"),
    AUTORIZADAS: contar("AUTORIZADAS"),
    RECHAZADAS: contar("RECHAZADAS"),
  };
}

export interface FilaEstimacion {
  estimacion: EstimacionObra;
  contrato: ContratoObra;
  /** Desglose de importes, tal como se guardó. */
  importeBruto: number;
  amortizacionAnticipo: number;
  fondoGarantia: number;
  importeNeto: number;
  registro: string;
  autorizo: string;
}

/** Filas de la tabla con su desglose y los nombres, de la más reciente a la más antigua. */
export function filasEstimaciones(
  estimaciones: readonly EstimacionObra[],
  contratos: readonly ContratoObra[],
  usuarios: readonly { id: string; nombre: string }[],
): FilaEstimacion[] {
  return estimaciones
    .flatMap((estimacion) => {
      const contrato = contratos.find((c) => c.id === estimacion.contratoObraId);
      if (!contrato) return [];
      return [
        {
          estimacion,
          contrato,
          importeBruto: estimacion.importeBruto,
          amortizacionAnticipo: estimacion.amortizacionAnticipo,
          fondoGarantia: estimacion.fondoGarantia,
          importeNeto: estimacion.importeNeto,
          registro: nombreDe(usuarios, estimacion.registradaPor),
          autorizo: estimacion.autorizadaPor
            ? nombreDe(usuarios, estimacion.autorizadaPor)
            : "—",
        },
      ];
    })
    .sort(
      (a, b) =>
        b.estimacion.registradaEn.localeCompare(a.estimacion.registradaEn) ||
        b.estimacion.id.localeCompare(a.estimacion.id),
    );
}

export interface ResumenEstimadoContrato {
  contrato: ContratoObra;
  /** Importe bruto de las estimaciones vivas (no rechazadas). */
  estimado: number;
  /** Importe bruto de lo autorizado. */
  autorizado: number;
  /** Importe del volumen validado de semanas cerradas que aún no se estima. */
  porEstimar: number;
}

/** Lo estimado, lo autorizado y lo pendiente por estimar de cada contrato a `hoy`. */
export function resumenEstimado(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): ResumenEstimadoContrato[] {
  return contratos.map((contrato) => {
    const propias = estimaciones.filter((e) => e.contratoObraId === contrato.id);
    const porEstimar = volumenPorEstimar(contrato, cortes, estimaciones, hoy);
    return {
      contrato,
      estimado: propias
        .filter((e) => e.estado !== "RECHAZADA")
        .reduce((s, e) => s + e.importeBruto, 0),
      autorizado: propias
        .filter((e) => e.estado === "AUTORIZADA_PMO")
        .reduce((s, e) => s + e.importeBruto, 0),
      porEstimar: importeBrutoEstimacion(
        contrato,
        Object.entries(porEstimar).map(([conceptoId, volumen]) => ({
          conceptoId,
          volumen,
        })),
      ),
    };
  });
}

export interface FilaVolumenEstimacion {
  concepto: ConceptoObra;
  volumen: number;
  importe: number;
}

/** Volúmenes de la estimación con su importe (volumen × precio unitario). */
export function volumenesDeEstimacion(
  estimacion: EstimacionObra,
  contrato: ContratoObra,
): FilaVolumenEstimacion[] {
  return contrato.conceptos.flatMap((concepto) => {
    const volumen =
      estimacion.volumenes.find((v) => v.conceptoId === concepto.id)?.volumen ?? 0;
    return volumen > 0
      ? [{ concepto, volumen, importe: volumen * concepto.precioUnitario }]
      : [];
  });
}

/** Contratos con volumen validado de semanas cerradas que todavía no se ha estimado. */
export function contratosEstimables(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): ContratoObra[] {
  return contratos.filter((c) => tienePorEstimar(c, cortes, estimaciones, hoy));
}

export interface ResumenCapturaEstimacion {
  /** Volumen por estimar de cada concepto. */
  porEstimar: Record<string, number>;
  importes: ImportesEstimacion;
}

/** Lo que se puede estimar y el desglose en vivo de lo que se lleva tecleado. */
export function resumenCapturaEstimacion(
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  volumenes: readonly VolumenCorte[],
  hoy: FechaISO,
): ResumenCapturaEstimacion {
  return {
    porEstimar: volumenPorEstimar(contrato, cortes, estimaciones, hoy),
    importes: calcularImportes(contrato, volumenes, estimaciones),
  };
}

/** Historial: quién registró y firmó, y quién autorizó o rechazó. */
export function eventosDeEstimacion(
  estimacion: EstimacionObra,
  usuarios: readonly { id: string; nombre: string }[],
): EventoTimeline[] {
  const eventos: EventoTimeline[] = [
    {
      id: "firma",
      titulo: `${nombreDe(usuarios, estimacion.validadaPor ?? estimacion.registradaPor)} registró y firmó`,
      detalle: estimacion.nota,
      fecha: estimacion.registradaEn,
      tono: "azul",
    },
  ];
  if (estimacion.resueltaEn && estimacion.autorizadaPor) {
    const autorizada = estimacion.estado === "AUTORIZADA_PMO";
    eventos.push({
      id: "resolucion",
      titulo: `${nombreDe(usuarios, estimacion.autorizadaPor)} ${autorizada ? "autorizó el pago" : "rechazó"}`,
      detalle: estimacion.comentario,
      fecha: estimacion.resueltaEn,
      tono: autorizada ? "verde" : "rojo",
    });
  }
  return eventos;
}

/** Por qué no se puede cancelar la autorización; `undefined` si se puede. */
export function motivoSinCancelar(
  estimacion: EstimacionObra,
  cuenta: Pick<CuentaPorPagar, "pagado" | "cancelada"> | undefined,
): string | undefined {
  if (estimacion.estado !== "AUTORIZADA_PMO") return "La estimación no está autorizada.";
  if (!estimacion.cuentaPorPagarId || !cuenta) {
    return "Sin cuenta ligada (histórico): no hay cuenta por pagar que cancelar.";
  }
  if (cuenta.cancelada) return "Su cuenta por pagar ya está cancelada.";
  if (cuenta.pagado > 0) {
    return "Su cuenta por pagar ya tiene pagos: anúlalos en finanzas antes de cancelar.";
  }
  return undefined;
}
