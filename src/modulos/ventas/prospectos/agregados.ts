import { sumar } from "@/nucleo/dinero";
import { mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETAPAS_TABLERO,
  ETIQUETA_ETAPA,
  prospectoActivo,
  tasaDeCierre,
} from "../dominio/prospectos";
import type { EtapaProspecto, OrigenProspecto, Prospecto } from "../dominio/tipos";
import { CUALQUIER_VENDEDOR, deVendedor, visiblesPara } from "../dominio/visibilidad";

/** Valor del filtro de origen que no filtra. */
export const CUALQUIER_ORIGEN = "todos";

export interface FiltroProspectos {
  vendedorId: string;
  origen: OrigenProspecto | typeof CUALQUIER_ORIGEN;
}

export const FILTRO_INICIAL: FiltroProspectos = {
  vendedorId: CUALQUIER_VENDEDOR,
  origen: CUALQUIER_ORIGEN,
};

/** Lo que ve quien entra (decisión 7) con los filtros de vendedor y origen. */
export function filtrarProspectos(
  prospectos: readonly Prospecto[],
  alcance: { usuarioId: string | undefined; verEquipo: boolean },
  filtro: FiltroProspectos,
): Prospecto[] {
  const visibles = visiblesPara(prospectos, alcance.usuarioId, alcance.verEquipo);
  return deVendedor(
    visibles,
    alcance.verEquipo ? filtro.vendedorId : CUALQUIER_VENDEDOR,
  ).filter((p) => filtro.origen === CUALQUIER_ORIGEN || p.origen === filtro.origen);
}

export interface KpisProspectos {
  abiertos: number;
  /** Valor estimado de los abiertos: sin ganados ni perdidos. */
  valorEmbudo: number;
  /** Ganados cuyo cierre cae en el mes de `hoy`. */
  ganadosDelMes: number;
  /** Ganados sobre ganados más perdidos; `null` sin cerrados. */
  tasaCierre: number | null;
}

export function kpisProspectos(
  prospectos: readonly Prospecto[],
  hoy: FechaISO,
): KpisProspectos {
  const abiertos = prospectos.filter(prospectoActivo);
  return {
    abiertos: abiertos.length,
    valorEmbudo: sumar(abiertos.map((p) => p.valorEstimado)),
    ganadosDelMes: prospectos.filter(
      (p) =>
        p.etapa === "GANADO" &&
        p.fechaCierre !== undefined &&
        mesDe(p.fechaCierre) === mesDe(hoy),
    ).length,
    tasaCierre: tasaDeCierre(prospectos),
  };
}

export interface ColumnaTablero {
  id: EtapaProspecto;
  titulo: string;
  valor: number;
  items: Prospecto[];
}

/** Columnas del tablero hasta Ganado, con su valor; los más recientes primero. */
export function columnasTablero(prospectos: readonly Prospecto[]): ColumnaTablero[] {
  return ETAPAS_TABLERO.map((etapa) => {
    const items = prospectos
      .filter((p) => p.etapa === etapa)
      .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn) || a.id.localeCompare(b.id));
    return {
      id: etapa,
      titulo: ETIQUETA_ETAPA[etapa],
      valor: sumar(items.map((p) => p.valorEstimado)),
      items,
    };
  });
}
