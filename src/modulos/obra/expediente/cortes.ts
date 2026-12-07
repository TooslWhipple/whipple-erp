import type { EventoTimeline, TonoChip } from "@/components/shared";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  OBRA_COMPLETA,
  acumuladoComprometido,
  avanceFisicoContrato,
  montoContrato,
} from "../dominio/obra";
import type {
  ConceptoObra,
  ContratoObra,
  CorteSemanal,
  EstadoCorte,
} from "../dominio/tipos";
import { nombreDe } from "./agregados";

/** Etiqueta y tono de cada estado de un corte. */
export const ESTADO_CORTE: Readonly<
  Record<EstadoCorte, { etiqueta: string; tono: TonoChip }>
> = {
  CAPTURADO: { etiqueta: "Capturado", tono: "morado" },
  FIRMADO_SUPERVISOR: { etiqueta: "Por validar", tono: "ambar" },
  VALIDADO_PMO: { etiqueta: "Validado", tono: "verde" },
  RECHAZADO: { etiqueta: "Rechazado", tono: "rojo" },
};

export type FiltroCortes = "TODOS" | "POR_VALIDAR" | "VALIDADOS" | "RECHAZADOS";

const ESTADOS_DEL_FILTRO: Readonly<Record<FiltroCortes, readonly EstadoCorte[] | null>> =
  {
    TODOS: null,
    POR_VALIDAR: ["CAPTURADO", "FIRMADO_SUPERVISOR"],
    VALIDADOS: ["VALIDADO_PMO"],
    RECHAZADOS: ["RECHAZADO"],
  };

export const OPCIONES_FILTRO_CORTES: readonly {
  valor: FiltroCortes;
  etiqueta: string;
}[] = [
  { valor: "TODOS", etiqueta: "Todos" },
  { valor: "POR_VALIDAR", etiqueta: "Por validar" },
  { valor: "VALIDADOS", etiqueta: "Validados" },
  { valor: "RECHAZADOS", etiqueta: "Rechazados" },
];

/** Cortes de un estado (filtro) y, si se pide, de un contrato. */
export function filtrarCortes(
  cortes: readonly CorteSemanal[],
  filtro: FiltroCortes,
  contratoId?: string,
): CorteSemanal[] {
  const estados = ESTADOS_DEL_FILTRO[filtro];
  return cortes.filter(
    (c) =>
      (estados === null || estados.includes(c.estado)) &&
      (contratoId === undefined || c.contratoObraId === contratoId),
  );
}

export function conteoCortes(
  cortes: readonly CorteSemanal[],
  contratoId?: string,
): Record<FiltroCortes, number> {
  const contar = (filtro: FiltroCortes) =>
    filtrarCortes(cortes, filtro, contratoId).length;
  return {
    TODOS: contar("TODOS"),
    POR_VALIDAR: contar("POR_VALIDAR"),
    VALIDADOS: contar("VALIDADOS"),
    RECHAZADOS: contar("RECHAZADOS"),
  };
}

export interface FilaCorte {
  corte: CorteSemanal;
  contrato: ContratoObra;
  /** Importe ejecutado en la semana (volumen por precio unitario). */
  importe: number;
  /** Avance de la semana como fracción del monto del contrato. */
  avanceSemana: number;
  capturo: string;
  valido: string;
}

/** Importe de los volúmenes de un periodo a los precios del contrato. */
export function importeDeVolumenes(
  contrato: ContratoObra,
  volumenes: CorteSemanal["volumenes"],
): number {
  return volumenes.reduce((suma, v) => {
    const concepto = contrato.conceptos.find((c) => c.id === v.conceptoId);
    return suma + v.volumen * (concepto?.precioUnitario ?? 0);
  }, 0);
}

/** Filas de la tabla de cortes, de la semana más reciente a la más antigua. */
export function filasCortes(
  cortes: readonly CorteSemanal[],
  contratos: readonly ContratoObra[],
  usuarios: readonly { id: string; nombre: string }[],
): FilaCorte[] {
  return cortes
    .flatMap((corte) => {
      const contrato = contratos.find((c) => c.id === corte.contratoObraId);
      if (!contrato) return [];
      const importe = importeDeVolumenes(contrato, corte.volumenes);
      const monto = montoContrato(contrato);
      return [
        {
          corte,
          contrato,
          importe,
          avanceSemana: monto > 0 ? importe / monto : 0,
          capturo: nombreDe(usuarios, corte.capturadoPor),
          valido: corte.validadoPor ? nombreDe(usuarios, corte.validadoPor) : "—",
        },
      ];
    })
    .sort(
      (a, b) =>
        b.corte.semana.localeCompare(a.corte.semana) ||
        b.corte.id.localeCompare(a.corte.id),
    );
}

export interface FilaVolumenCorte {
  concepto: ConceptoObra;
  /** Volumen de esa semana. */
  semana: number;
  /** Acumulado de los cortes vivos hasta esa semana, inclusive. */
  acumulado: number;
}

/** Volúmenes de un corte contra el acumulado de su contrato a esa semana. */
export function volumenesDeCorte(
  corte: CorteSemanal,
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
): FilaVolumenCorte[] {
  const hastaSemana = cortes.filter(
    (c) => c.contratoObraId === contrato.id && c.semana <= corte.semana,
  );
  const acumulado = acumuladoComprometido(contrato.id, hastaSemana);
  return contrato.conceptos.map((concepto) => ({
    concepto,
    semana: corte.volumenes.find((v) => v.conceptoId === concepto.id)?.volumen ?? 0,
    acumulado: acumulado[concepto.id] ?? 0,
  }));
}

/** Historial de firmas del corte: capturó y firmó, y luego validó o rechazó. */
export function eventosDeCorte(
  corte: CorteSemanal,
  usuarios: readonly { id: string; nombre: string }[],
): EventoTimeline[] {
  const eventos: EventoTimeline[] = [
    {
      id: "firma",
      titulo: `${nombreDe(usuarios, corte.firmadoPor ?? corte.capturadoPor)} capturó y firmó`,
      detalle: corte.nota,
      fecha: corte.firmadoEn ?? corte.semana,
      tono: "azul",
    },
  ];
  if (corte.validadoEn && corte.validadoPor) {
    const validado = corte.estado === "VALIDADO_PMO";
    eventos.push({
      id: "resolucion",
      titulo: `${nombreDe(usuarios, corte.validadoPor)} ${validado ? "validó" : "rechazó"}`,
      detalle: corte.comentario,
      fecha: corte.validadoEn,
      tono: validado ? "verde" : "rojo",
    });
  }
  return eventos;
}

/**
 * Lunes que se pueden capturar (decisión 14): de la semana de inicio del
 * contrato a la semana en curso o la del fin planeado, la anterior, sin las que
 * ya tienen un corte vivo. Pasado el fin planeado se ofrecen también las
 * semanas hasta la en curso, solo si el avance físico es menor que 0.999.
 */
export function semanasCapturables(
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
  hoy: FechaISO,
): FechaISO[] {
  const enCurso = lunesDeSemana(hoy);
  const finPlan = lunesDeSemana(contrato.finPlan);
  const pendiente = avanceFisicoContrato(contrato, cortes, hoy) < OBRA_COMPLETA;
  const ultima =
    finPlan < enCurso && pendiente ? enCurso : finPlan < enCurso ? finPlan : enCurso;
  const ocupadas = new Set(
    cortes
      .filter((c) => c.contratoObraId === contrato.id && c.estado !== "RECHAZADO")
      .map((c) => c.semana),
  );
  const semanas: FechaISO[] = [];
  for (let s = lunesDeSemana(contrato.inicioPlan); s <= ultima; s = sumarDias(s, 7)) {
    if (!ocupadas.has(s)) semanas.push(s);
  }
  return semanas;
}

/** Contratos con alguna semana por capturar. */
export function contratosCapturables(
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  hoy: FechaISO,
): ContratoObra[] {
  return contratos.filter((c) => semanasCapturables(c, cortes, hoy).length > 0);
}

export interface FilaCaptura {
  concepto: ConceptoObra;
  /** Acumulado de los cortes vivos antes de esta captura. */
  anterior: number;
  /** Lo que aún se puede capturar: contratado menos lo anterior. */
  disponible: number;
  /** Volumen capturado esta semana (0 si el campo está vacío o no es número). */
  semana: number;
  nuevoAcumulado: number;
  /** Fracción del volumen contratado con el nuevo acumulado. */
  avance: number;
}

export interface ResumenCaptura {
  filas: FilaCaptura[];
  /** Importe de la semana. */
  importe: number;
  /** Avance del contrato (0-1) incluyendo lo capturado. */
  avanceNuevo: number;
}

function aVolumen(texto: string | undefined): number {
  const valor = Number(texto);
  return texto !== undefined && texto.trim() !== "" && Number.isFinite(valor) ? valor : 0;
}

/** Tabla del diálogo de captura: lo contratado, lo comprometido, lo disponible y lo nuevo. */
export function resumenCaptura(
  contrato: ContratoObra,
  cortes: readonly CorteSemanal[],
  textos: Readonly<Record<string, string>>,
): ResumenCaptura {
  const previo = acumuladoComprometido(contrato.id, cortes);
  const filas = contrato.conceptos.map<FilaCaptura>((concepto) => {
    const anterior = previo[concepto.id] ?? 0;
    const semana = aVolumen(textos[concepto.id]);
    const nuevoAcumulado = anterior + semana;
    return {
      concepto,
      anterior,
      disponible: Math.max(0, concepto.volumenContratado - anterior),
      semana,
      nuevoAcumulado,
      avance:
        concepto.volumenContratado > 0 ? nuevoAcumulado / concepto.volumenContratado : 0,
    };
  });
  const monto = montoContrato(contrato);
  const ganado = filas.reduce(
    (suma, f) =>
      suma +
      Math.min(f.nuevoAcumulado, f.concepto.volumenContratado) *
        f.concepto.precioUnitario,
    0,
  );
  return {
    filas,
    importe: filas.reduce((suma, f) => suma + f.semana * f.concepto.precioUnitario, 0),
    avanceNuevo: monto > 0 ? ganado / monto : 0,
  };
}
