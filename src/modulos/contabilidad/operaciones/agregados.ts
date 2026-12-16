import type { TonoChip } from "@/components/shared";

import {
  resumenDeEstatus,
  type EstatusPolizaOperacion,
  type OperacionContable,
  type ResumenDeEstatus,
  type TipoOperacion,
} from "../dominio/estatus";

/*
 * Estatus por operación (sub-plan 09 del catálogo 88): pestañas por estatus
 * de póliza y filtro por tipo de operación sobre las del mes en curso.
 */

export type PestanaOperaciones = "TODAS" | "PENDIENTES" | "POR_CONFIRMAR" | "GENERADAS";

export const ETIQUETA_PESTANA_OPERACIONES: Record<PestanaOperaciones, string> = {
  TODAS: "Todas",
  PENDIENTES: "Pendientes",
  POR_CONFIRMAR: "Por confirmar",
  GENERADAS: "Generadas",
};

export const PESTANAS_OPERACIONES: readonly PestanaOperaciones[] = [
  "TODAS",
  "PENDIENTES",
  "POR_CONFIRMAR",
  "GENERADAS",
];

export type FiltroTipoOperacion = TipoOperacion | "TODOS";

export const TONO_ESTATUS_POLIZA: Record<EstatusPolizaOperacion, TonoChip> = {
  GENERADA: "verde",
  POR_CONFIRMAR: "ambar",
  PENDIENTE: "rojo",
  FUERA_DE_MONEDA: "neutro",
};

const ESTATUS_DE_PESTANA: Record<
  Exclude<PestanaOperaciones, "TODAS">,
  EstatusPolizaOperacion
> = {
  PENDIENTES: "PENDIENTE",
  POR_CONFIRMAR: "POR_CONFIRMAR",
  GENERADAS: "GENERADA",
};

/** Las operaciones de la pestaña y del tipo elegidos. */
export function filtrarOperaciones(
  operaciones: readonly OperacionContable[],
  pestana: PestanaOperaciones,
  tipo: FiltroTipoOperacion,
): OperacionContable[] {
  return operaciones.filter(
    (operacion) =>
      (pestana === "TODAS" || operacion.estatus === ESTATUS_DE_PESTANA[pestana]) &&
      (tipo === "TODOS" || operacion.tipo === tipo),
  );
}

/** Cuántas operaciones del tipo elegido caen en cada pestaña. */
export function conteoPorPestana(
  operaciones: readonly OperacionContable[],
  tipo: FiltroTipoOperacion,
): Record<PestanaOperaciones, number> {
  const contar = (pestana: PestanaOperaciones) =>
    filtrarOperaciones(operaciones, pestana, tipo).length;
  return {
    TODAS: contar("TODAS"),
    PENDIENTES: contar("PENDIENTES"),
    POR_CONFIRMAR: contar("POR_CONFIRMAR"),
    GENERADAS: contar("GENERADAS"),
  };
}

/** Los indicadores del mes: los conteos del dominio. */
export function kpisDeOperaciones(
  operaciones: readonly OperacionContable[],
): ResumenDeEstatus {
  return resumenDeEstatus(operaciones);
}
