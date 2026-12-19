import { finDeMes, inicioDeMes, lunesDeSemana, mesDe, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { porId } from "../dominio/activos";
import {
  ESTADOS_VISIBLES,
  ETIQUETA_ESTADO_ORDEN,
  equiposEnTaller,
  estadoVisible,
  ordenesVencidas,
  preventivosDeLaSemana,
} from "../dominio/ordenes";
import {
  TODOS,
  type CategoriaMantenimiento,
  type CentroDeMantenimiento,
  type EstadoVisibleOrden,
  type OrdenDeMantenimiento,
  type TipoOrden,
  type Todos,
} from "../dominio/tipos";

/** Una orden con lo que la pantalla muestra de ella. */
export interface FilaOrden {
  orden: OrdenDeMantenimiento;
  estado: EstadoVisibleOrden;
  centro: CentroDeMantenimiento;
}

export function filasDeOrdenes(
  ordenes: readonly OrdenDeMantenimiento[],
  centros: readonly CentroDeMantenimiento[],
  hoy: FechaISO,
): FilaOrden[] {
  return ordenes
    .map((orden) => ({
      orden,
      estado: estadoVisible(orden, hoy),
      centro: porId(centros, orden.centroId, "Centro"),
    }))
    .sort((a, b) => a.orden.fechaProgramada.localeCompare(b.orden.fechaProgramada));
}

export interface FiltroOrdenes {
  centroId: string | Todos;
  tipo: TipoOrden | Todos;
  categoria: CategoriaMantenimiento | Todos;
  estado: EstadoVisibleOrden | Todos;
}

export const FILTRO_INICIAL: FiltroOrdenes = {
  centroId: TODOS,
  tipo: TODOS,
  categoria: TODOS,
  estado: TODOS,
};

export function hayFiltros(filtro: FiltroOrdenes): boolean {
  return Object.values(filtro).some((valor) => valor !== TODOS);
}

export function filtrarOrdenes(
  filas: readonly FilaOrden[],
  filtro: FiltroOrdenes,
): FilaOrden[] {
  return filas.filter(
    (f) =>
      (filtro.centroId === TODOS || f.orden.centroId === filtro.centroId) &&
      (filtro.tipo === TODOS || f.orden.tipo === filtro.tipo) &&
      (filtro.categoria === TODOS || f.orden.categoria === filtro.categoria) &&
      (filtro.estado === TODOS || f.estado === filtro.estado),
  );
}

/** Columnas del tablero: una por estado visible, en el orden del flujo. */
export function columnasPorEstado(
  filas: readonly FilaOrden[],
): { id: EstadoVisibleOrden; titulo: string; items: FilaOrden[] }[] {
  return ESTADOS_VISIBLES.map((estado) => ({
    id: estado,
    titulo: ETIQUETA_ESTADO_ORDEN[estado],
    items: filas.filter((f) => f.estado === estado),
  }));
}

/** Un día del calendario mensual. */
export interface DiaCalendario {
  fecha: FechaISO;
  /** `false` en los días de relleno de la semana anterior o siguiente. */
  delMes: boolean;
  filas: FilaOrden[];
}

/**
 * Calendario de un mes (`AAAA-MM`) en semanas de lunes a domingo; cada orden
 * cae en el día de su fecha programada.
 */
export function calendarioDelMes(
  filas: readonly FilaOrden[],
  mes: string,
): DiaCalendario[][] {
  const primero = inicioDeMes(`${mes}-01`);
  const ultimo = finDeMes(primero);
  const semanas: DiaCalendario[][] = [];
  for (let lunes = lunesDeSemana(primero); lunes <= ultimo; lunes = sumarDias(lunes, 7)) {
    semanas.push(
      Array.from({ length: 7 }, (_, i) => {
        const fecha = sumarDias(lunes, i);
        return {
          fecha,
          delMes: mesDe(fecha) === mes,
          filas: filas.filter((f) => f.orden.fechaProgramada === fecha),
        };
      }),
    );
  }
  return semanas;
}

/** Los tres indicadores de la referencia, con las reglas del dominio. */
export function indicadoresOrdenes(
  ordenes: readonly OrdenDeMantenimiento[],
  hoy: FechaISO,
): { enTaller: number; preventivosSemana: number; vencidos: number } {
  return {
    enTaller: equiposEnTaller(ordenes),
    preventivosSemana: preventivosDeLaSemana(ordenes, hoy),
    vencidos: ordenesVencidas(ordenes, hoy),
  };
}
