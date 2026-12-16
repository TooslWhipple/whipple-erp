import type { TonoChip } from "@/components/shared";
import {
  danosDelPeriodo,
  indiceDeDanos,
  redondearCantidad,
  type DanoDeMercancia,
} from "@/modulos/inventario";
import { formatPorcentaje } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { estadoDeOrden } from "./compras";
import { DIAS_GUIA_SIN_FOTO, llegadasSinGuia, type LlegadaDeOrden } from "./llegadas";
import { seguimientoDe, type DatosDeSeguimiento } from "./pedidos";
import type { OrdenCompra, Recepcion } from "./tipos";

/*
 * Scorecard de proveedores (captura `p24-2` traducida a mercancía, decisión
 * 16 del sub-plan 10b). Diseño propio, por validar con Allan: los umbrales del
 * Score IQ no se explican en la captura, así que todos viven aquí.
 */

/** Meses hacia atrás que se evalúan. */
export const VENTANA_SCORECARD_MESES = 6;
/** Merma tolerada: por encima pinta rojo y da alerta. */
export const TOLERANCIA_DE_MERMA = 0.03;
/** Peso de cada componente del puntaje; suman 1. */
export const PESOS_DEL_SCORE = {
  puntualidad: 0.4,
  cumplimiento: 0.3,
  calidad: 0.2,
  precio: 0.1,
} as const;
/** Una tasa de daños de 10 % deja la calidad en cero. */
export const TOPE_TASA_DE_DANOS = 0.1;
/** Un sobreprecio de 10 % deja el precio en cero. */
export const TOPE_SOBREPRECIO = 0.1;
/** Desde este puntaje el proveedor es verde. */
export const CORTE_VERDE = 80;
/** Desde este puntaje el proveedor es amarillo. */
export const CORTE_AMARILLO = 65;
/** Debajo de esta puntualidad hay alerta. */
export const PUNTUALIDAD_MINIMA = 0.7;
/** Pareto: clase A hasta el 70 % acumulado de compras, B hasta el 90 %. */
const CORTE_CLASE_A = 0.7;
const CORTE_CLASE_B = 0.9;

export type ClaseDeProveedor = "A" | "B" | "C";
export type NivelDeScore = "VERDE" | "AMARILLO" | "ROJO";

export const ETIQUETA_NIVEL_SCORE: Record<NivelDeScore, string> = {
  VERDE: "Verde",
  AMARILLO: "Amarillo",
  ROJO: "Rojo",
};

export const TONO_NIVEL_SCORE: Record<NivelDeScore, TonoChip> = {
  VERDE: "verde",
  AMARILLO: "ambar",
  ROJO: "rojo",
};

/** Del mejor al peor. */
export const NIVELES_DE_SCORE: readonly NivelDeScore[] = ["VERDE", "AMARILLO", "ROJO"];

export interface ScorecardDeProveedor {
  proveedorId: string;
  clase: ClaseDeProveedor;
  ordenes: number;
  piezasPedidas: number;
  piezasRecibidas: number;
  /** 0 a 1. */
  puntualidad: number;
  /** Fracciones de 0 a 1. */
  cumplimiento: number;
  tasaDeDanos: number | null;
  merma: number;
  tolerancia: number;
  /** Fracción: 0.02 es 2 % sobre la lista; `null` sin dato. */
  precioVsLista: number | null;
  /** `tasaDeDanos` y `precioVsLista` en `null` no pesan: los demás pesos se reescalan a 100. */
  score: number;
  nivel: NivelDeScore;
  alertas: string[];
}

/** Verde desde 80, amarillo desde 65, rojo debajo. */
export function nivelDeScore(score: number): NivelDeScore {
  if (score >= CORTE_VERDE) return "VERDE";
  if (score >= CORTE_AMARILLO) return "AMARILLO";
  return "ROJO";
}

/** Clase A, B o C por compras (Pareto): A mientras lo acumulado antes de él no llegue al 70 %. */
export function clasesDeProveedores(
  compras: readonly { proveedorId: string; total: number }[],
): Map<string, ClaseDeProveedor> {
  const ordenadas = [...compras].sort((a, b) => b.total - a.total);
  const total = ordenadas.reduce((s, c) => s + c.total, 0);
  const clases = new Map<string, ClaseDeProveedor>();
  let acumulado = 0;
  for (const compra of ordenadas) {
    const previo = total > 0 ? acumulado / total : 0;
    clases.set(
      compra.proveedorId,
      previo < CORTE_CLASE_A ? "A" : previo < CORTE_CLASE_B ? "B" : "C",
    );
    acumulado += compra.total;
  }
  return clases;
}

/** Lo que pide el scorecard; todo de todas las sucursales. */
export interface DatosDeScorecard {
  ordenes: readonly OrdenCompra[];
  recepciones: readonly Recepcion[];
  seguimientos: readonly DatosDeSeguimiento[];
  danos: readonly DanoDeMercancia[];
  llegadas: readonly LlegadaDeOrden[];
  /** Costo de lista (catálogo) de cada producto. */
  costos: ReadonlyMap<string, number>;
}

/** Una orden que ya venció: comprometida hasta hoy o recibida. */
interface OrdenEvaluada {
  orden: OrdenCompra;
  fechaComprometida: FechaISO;
  recibida: boolean;
  /** Fecha de la última recepción, si se recibió completa. */
  recibidaEl?: FechaISO;
}

function ordenesEvaluadas(
  proveedorId: string,
  datos: Pick<DatosDeScorecard, "ordenes" | "recepciones" | "seguimientos">,
  desde: FechaISO,
  hasta: FechaISO,
  hoy: FechaISO,
): OrdenEvaluada[] {
  return datos.ordenes
    .filter(
      (o) =>
        o.proveedorId === proveedorId &&
        !o.cancelada &&
        o.fecha >= desde &&
        o.fecha <= hasta,
    )
    .map((orden) => {
      const { fechaComprometida } = seguimientoDe(orden, datos.seguimientos);
      const recibida = estadoDeOrden(orden) === "RECIBIDA";
      const recibidaEl = recibida
        ? datos.recepciones
            .filter((r) => r.ordenId === orden.id)
            .map((r) => r.fecha)
            .sort()
            .at(-1)
        : undefined;
      return {
        orden,
        fechaComprometida,
        recibida,
        ...(recibidaEl ? { recibidaEl } : {}),
      };
    })
    .filter((e) => e.recibida || e.fechaComprometida <= hoy);
}

/** Recibidas completas en o antes de su fecha comprometida entre las vencidas; una vencida sin recibir es tarde. */
export function puntualidadDe(
  evaluadas: readonly Pick<
    OrdenEvaluada,
    "fechaComprometida" | "recibida" | "recibidaEl"
  >[],
): number {
  if (evaluadas.length === 0) return 0;
  const puntuales = evaluadas.filter(
    (e) =>
      e.recibida && e.recibidaEl !== undefined && e.recibidaEl <= e.fechaComprometida,
  ).length;
  return puntuales / evaluadas.length;
}

/** Lo que se pidió y no llegó útil: 1 − cumplimiento × (1 − tasa de daños). */
export function mermaDe(cumplimiento: number, tasaDeDanos: number | null): number {
  return 1 - cumplimiento * (1 - (tasaDeDanos ?? 0));
}

/** Componentes del puntaje, de 0 a 1; `null` no pesa. */
export interface ComponentesDelScore {
  puntualidad: number;
  cumplimiento: number;
  calidad: number | null;
  precio: number | null;
}

/** Puntaje de 0 a 100, entero, con los pesos de los componentes con dato reescalados. */
export function puntajeDelScore(componentes: ComponentesDelScore): number {
  const partes = (Object.keys(PESOS_DEL_SCORE) as (keyof ComponentesDelScore)[]).flatMap(
    (clave) => {
      const valor = componentes[clave];
      return valor === null ? [] : [{ peso: PESOS_DEL_SCORE[clave], valor }];
    },
  );
  const pesos = partes.reduce((s, p) => s + p.peso, 0);
  const puntaje = partes.reduce((s, p) => s + p.peso * p.valor, 0) / pesos;
  return Math.round(puntaje * 100);
}

function sumaDePiezas(valores: readonly number[]): number {
  return redondearCantidad(valores.reduce((a, b) => a + b, 0));
}

/** Promedio ponderado por importe de (costo de la orden entre costo de lista) − 1; `null` sin productos con lista. */
function precioContraLista(
  evaluadas: readonly OrdenEvaluada[],
  costos: ReadonlyMap<string, number>,
): number | null {
  let importe = 0;
  let ponderado = 0;
  for (const { orden } of evaluadas) {
    for (const partida of orden.partidas) {
      const lista = partida.productoId ? costos.get(partida.productoId) : undefined;
      if (lista === undefined || lista <= 0) continue;
      const peso = partida.cantidad * partida.costoUnitario;
      importe += peso;
      ponderado += peso * (partida.costoUnitario / lista - 1);
    }
  }
  return importe > 0 ? ponderado / importe : null;
}

/**
 * El scorecard de un proveedor con sus órdenes vencidas de la ventana
 * (decisión 16); `null` si no tiene ninguna: ese proveedor no aparece.
 */
export function calcularScorecard(
  proveedorId: string,
  datos: DatosDeScorecard,
  clase: ClaseDeProveedor,
  desde: FechaISO,
  hasta: FechaISO,
  hoy: FechaISO,
): ScorecardDeProveedor | null {
  const evaluadas = ordenesEvaluadas(proveedorId, datos, desde, hasta, hoy);
  if (evaluadas.length === 0) {
    return null;
  }
  const partidas = evaluadas.flatMap((e) => e.orden.partidas);
  const piezasPedidas = sumaDePiezas(partidas.map((p) => p.cantidad));
  const piezasRecibidas = sumaDePiezas(
    partidas.map((p) => Math.min(p.cantidadRecibida, p.cantidad)),
  );
  const cumplimiento = piezasPedidas > 0 ? piezasRecibidas / piezasPedidas : 0;
  const danadas = indiceDeDanos(datos.danos, proveedorId, desde, hasta).piezas;
  const tasaDeDanos = piezasRecibidas > 0 ? Math.min(1, danadas / piezasRecibidas) : null;
  const merma = mermaDe(cumplimiento, tasaDeDanos);
  const puntualidad = puntualidadDe(evaluadas);
  const precioVsLista = precioContraLista(evaluadas, datos.costos);
  const score = puntajeDelScore({
    puntualidad,
    cumplimiento,
    calidad:
      tasaDeDanos === null ? null : Math.max(0, 1 - tasaDeDanos / TOPE_TASA_DE_DANOS),
    precio:
      precioVsLista === null
        ? null
        : Math.max(0, 1 - Math.max(0, precioVsLista) / TOPE_SOBREPRECIO),
  });

  const ordenesDelProveedor = new Set(
    datos.ordenes.filter((o) => o.proveedorId === proveedorId).map((o) => o.id),
  );
  const sinGuia = llegadasSinGuia(
    datos.llegadas.filter((l) => ordenesDelProveedor.has(l.ordenId)),
    hoy,
    DIAS_GUIA_SIN_FOTO,
  ).length;
  const alertas = [
    merma > TOLERANCIA_DE_MERMA
      ? `Merma de ${formatPorcentaje(merma)}, sobre la tolerancia de ${formatPorcentaje(TOLERANCIA_DE_MERMA)}`
      : null,
    puntualidad < PUNTUALIDAD_MINIMA
      ? `Puntualidad de ${formatPorcentaje(puntualidad)}, debajo de ${formatPorcentaje(PUNTUALIDAD_MINIMA, 0)}`
      : null,
    sinGuia > 0
      ? `${sinGuia} ${sinGuia === 1 ? "guía sin foto" : "guías sin foto"}`
      : null,
  ].filter((a): a is string => a !== null);

  return {
    proveedorId,
    clase,
    ordenes: evaluadas.length,
    piezasPedidas,
    piezasRecibidas,
    puntualidad,
    cumplimiento,
    tasaDeDanos,
    merma,
    tolerancia: TOLERANCIA_DE_MERMA,
    precioVsLista,
    score,
    nivel: nivelDeScore(score),
    alertas,
  };
}

/** De mayor a menor puntaje; empates por proveedor. */
export function ordenarScorecards<
  T extends Pick<ScorecardDeProveedor, "score" | "proveedorId">,
>(scorecards: readonly T[]): T[] {
  return [...scorecards].sort(
    (a, b) => b.score - a.score || a.proveedorId.localeCompare(b.proveedorId),
  );
}

/** Una orden evaluada en el detalle del proveedor. */
export interface FilaDeScorecard {
  ordenId: string;
  folio: string;
  fecha: FechaISO;
  fechaComprometida: FechaISO;
  piezasPedidas: number;
  piezasRecibidas: number;
  /** Daños del proveedor atribuidos a la orden por producto y fecha. */
  piezasDanadas: number;
  merma: number;
  puntual: boolean;
}

/**
 * El desglose por orden del scorecard de un proveedor. Un daño se atribuye a
 * la orden más reciente del proveedor, anterior o del mismo día, que trae su
 * producto; los que no encuentran orden no salen aquí.
 */
export function desgloseDeScorecard(
  proveedorId: string,
  datos: DatosDeScorecard,
  desde: FechaISO,
  hasta: FechaISO,
  hoy: FechaISO,
): FilaDeScorecard[] {
  const evaluadas = ordenesEvaluadas(proveedorId, datos, desde, hasta, hoy).sort((a, b) =>
    a.orden.fecha.localeCompare(b.orden.fecha),
  );
  const danadasPorOrden = new Map<string, number>();
  for (const dano of danosDelPeriodo(datos.danos, proveedorId, desde, hasta)) {
    const orden = evaluadas
      .filter(
        (e) =>
          e.orden.fecha <= dano.fecha &&
          e.orden.partidas.some((p) => p.productoId === dano.productoId),
      )
      .at(-1)?.orden;
    if (orden) {
      danadasPorOrden.set(orden.id, (danadasPorOrden.get(orden.id) ?? 0) + dano.cantidad);
    }
  }
  return evaluadas.map((e) => {
    const piezasPedidas = sumaDePiezas(e.orden.partidas.map((p) => p.cantidad));
    const piezasRecibidas = sumaDePiezas(
      e.orden.partidas.map((p) => Math.min(p.cantidadRecibida, p.cantidad)),
    );
    const piezasDanadas = danadasPorOrden.get(e.orden.id) ?? 0;
    const cumplimiento = piezasPedidas > 0 ? piezasRecibidas / piezasPedidas : 0;
    const tasa =
      piezasRecibidas > 0 ? Math.min(1, piezasDanadas / piezasRecibidas) : null;
    return {
      ordenId: e.orden.id,
      folio: e.orden.folio,
      fecha: e.orden.fecha,
      fechaComprometida: e.fechaComprometida,
      piezasPedidas,
      piezasRecibidas,
      piezasDanadas,
      merma: mermaDe(cumplimiento, tasa),
      puntual: puntualidadDe([e]) === 1,
    };
  });
}
