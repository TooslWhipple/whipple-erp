import type { TonoChip } from "@/components/shared";
import { FAMILIAS, FAMILIA_SIN_CLASIFICAR } from "@/modulos/inventario";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_ESTADO_DE_PROMOCION,
  TONO_ESTADO_DE_PROMOCION,
  estadoVisibleDePromocion,
  type Promocion,
} from "../dominio/promociones";

/*
 * Agregados de la pantalla de promociones (sub-plan 13 del catálogo 88): los
 * departamentos que se ofrecen, los filtros y el chip de estado.
 */

/** Valor de los filtros que no filtran. */
export const TODAS = "todas";

/** Los departamentos de los filtros y del diálogo: las familias de inventario y «Otros». */
export const DEPARTAMENTOS: readonly string[] = [...FAMILIAS, FAMILIA_SIN_CLASIFICAR];

export interface FiltrosDePromociones {
  sucursalId: string;
  departamento: string;
}

export const SIN_FILTROS: FiltrosDePromociones = {
  sucursalId: TODAS,
  departamento: TODAS,
};

export function hayFiltros(filtros: FiltrosDePromociones): boolean {
  return filtros.sucursalId !== TODAS || filtros.departamento !== TODAS;
}

/** Una lista vacía de alcance es «todos»: una promoción sin sucursales aplica en cualquiera. */
function alcanza(lista: readonly string[], valor: string): boolean {
  return valor === TODAS || lista.length === 0 || lista.includes(valor);
}

export function filtrarPromociones(
  promociones: readonly Promocion[],
  filtros: FiltrosDePromociones,
): Promocion[] {
  return promociones.filter(
    (p) =>
      alcanza(p.sucursales, filtros.sucursalId) &&
      alcanza(p.departamentos, filtros.departamento),
  );
}

/** Etiqueta y tono del estado que se muestra hoy. */
export function chipDeEstado(
  promocion: Pick<Promocion, "inicio" | "fin">,
  hoy: FechaISO,
): { etiqueta: string; tono: TonoChip } {
  const estado = estadoVisibleDePromocion(promocion, hoy);
  return {
    etiqueta: ETIQUETA_ESTADO_DE_PROMOCION[estado],
    tono: TONO_ESTADO_DE_PROMOCION[estado],
  };
}
