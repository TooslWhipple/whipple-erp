import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { contratoVigenteDe } from "../../dominio/ocupacion";
import type { ContratoRenta, Local } from "../../dominio/tipos";
import { estadoDeMeta, type EstadoDeMeta } from "../dominio/casos";
import type {
  CasoDeServicio,
  EstatusDeCaso,
  PrioridadDeCaso,
  TipoDeCaso,
} from "../dominio/tipos";

/*
 * Lo que muestra la pantalla de servicio a clientes (paso 13 del sub-plan 12):
 * filtros, orden por meta y los locatarios que se pueden elegir al abrir un
 * caso. Las reglas del caso viven en `dominio/casos.ts`.
 */

export const TODAS = "TODAS";

export interface FiltrosDeCasos {
  plazaId: string;
  estatus: EstatusDeCaso | typeof TODAS;
  prioridad: PrioridadDeCaso | typeof TODAS;
  tipo: TipoDeCaso | typeof TODAS;
}

export const SIN_FILTROS: FiltrosDeCasos = {
  plazaId: TODAS,
  estatus: TODAS,
  prioridad: TODAS,
  tipo: TODAS,
};

export function hayFiltros(filtros: FiltrosDeCasos): boolean {
  return Object.values(filtros).some((valor) => valor !== TODAS);
}

/** Los casos que cumplen todos los filtros a la vez. */
export function filtrarCasos(
  casos: readonly CasoDeServicio[],
  filtros: FiltrosDeCasos,
): CasoDeServicio[] {
  return casos.filter(
    (caso) =>
      (filtros.plazaId === TODAS || caso.plazaId === filtros.plazaId) &&
      (filtros.estatus === TODAS || caso.estatus === filtros.estatus) &&
      (filtros.prioridad === TODAS || caso.prioridad === filtros.prioridad) &&
      (filtros.tipo === TODAS || caso.tipo === filtros.tipo),
  );
}

/** Orden de la meta: primero lo que urge; los ya respondidos al final. */
const ORDEN_DE_META: Record<EstadoDeMeta, number> = {
  FUERA_DE_TIEMPO: 0,
  POR_VENCER: 1,
  EN_TIEMPO: 2,
};
const RESPONDIDO = 3;

function rangoDeMeta(caso: CasoDeServicio, ahora: MomentoISO): number {
  return caso.primeraRespuestaEl === undefined
    ? ORDEN_DE_META[estadoDeMeta(caso, ahora)]
    : RESPONDIDO;
}

/**
 * Fuera de tiempo, por vencer y en tiempo (los que esperan primera respuesta)
 * y al final los ya respondidos; dentro de cada grupo, el más antiguo primero.
 */
export function ordenarPorMeta(
  casos: readonly CasoDeServicio[],
  ahora: MomentoISO,
): CasoDeServicio[] {
  return casos.toSorted(
    (a, b) =>
      rangoDeMeta(a, ahora) - rangoDeMeta(b, ahora) ||
      a.abiertoEl.localeCompare(b.abiertoEl) ||
      a.folio.localeCompare(b.folio),
  );
}

export interface LocalConLocatario {
  local: Local;
  clienteId: string;
}

/** Los locales ocupados de la plaza con el cliente de su contrato vigente (decisión 21j). */
export function localesOcupadosConLocatario(
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  plazaId: string,
  hoy: FechaISO,
): LocalConLocatario[] {
  return locales
    .filter((local) => local.plazaId === plazaId && local.estatus === "OCUPADO")
    .flatMap((local) => {
      const contrato = contratoVigenteDe(local.id, contratos, hoy);
      return contrato ? [{ local, clienteId: contrato.clienteId }] : [];
    })
    .sort((a, b) => a.local.codigo.localeCompare(b.local.codigo));
}

/** Los clientes con contrato vigente en la plaza, sin repetir: el locatario de un caso sin local. */
export function locatariosDePlaza(
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  plazaId: string,
  hoy: FechaISO,
): string[] {
  return [
    ...new Set(
      localesOcupadosConLocatario(locales, contratos, plazaId, hoy).map(
        (ocupado) => ocupado.clienteId,
      ),
    ),
  ];
}
