import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { zonasDe } from "../dominio/armables";
import {
  entradasPorSemana,
  resumenDeTaller,
  resumenPorTipo,
  type FilaTaller,
  type ResumenTaller,
} from "../dominio/talleres";
import {
  TODOS,
  type Activo,
  type IngresoATaller,
  type Sede,
  type TipoDeEquipo,
  type Todos,
} from "../dominio/tipos";

/** Pestañas de la pantalla, como en la referencia. */
export const PESTANAS_TALLER = [
  "sede",
  "diagnostico",
  "mantenimiento",
  "cilindros",
  "vencimientos",
] as const;
export type PestanaTaller = (typeof PESTANAS_TALLER)[number];

export const ETIQUETA_PESTANA_TALLER: Readonly<Record<PestanaTaller, string>> = {
  sede: "Por sede",
  diagnostico: "Por diagnosticar",
  mantenimiento: "Mantenimiento",
  cilindros: "Cilindros",
  vencimientos: "Vencimientos",
};

/** Las zonas de los talleres, para el filtro. */
export function zonasDeTalleres(sedes: readonly Sede[]): string[] {
  return zonasDe(sedes.filter((s) => s.tipo === "TALLER"));
}

/** Las sedes en la zona elegida (o todas). */
export function sedesDeZona(sedes: readonly Sede[], zona: string | Todos): Sede[] {
  return sedes.filter((s) => zona === TODOS || s.zona === zona);
}

/** Los activos en la zona elegida (o todos). */
export function activosDeZona(
  activos: readonly Activo[],
  zona: string | Todos,
): Activo[] {
  return activos.filter((a) => zona === TODOS || a.zona === zona);
}

/** Cada taller con cuántos equipos tiene dentro, para el selector. */
export function talleresConConteo(
  sedes: readonly Sede[],
  filas: readonly FilaTaller[],
): { sede: Sede; equipos: number }[] {
  return sedes
    .filter((s) => s.tipo === "TALLER")
    .map((sede) => ({
      sede,
      equipos: filas.filter((f) => f.ingreso.sedeId === sede.id).length,
    }));
}

/** Lo de un taller: indicadores, entradas de las últimas 12 semanas y resumen por tipo. */
export function vistaDeTaller(
  sedeId: string,
  filas: readonly FilaTaller[],
  ingresos: readonly IngresoATaller[],
  tipos: readonly TipoDeEquipo[],
  hoy: FechaISO,
): {
  resumen: ResumenTaller;
  entradas: { semana: string; entradas: number }[];
  porTipo: ReturnType<typeof resumenPorTipo>;
} {
  const delTaller = filas.filter((f) => f.ingreso.sedeId === sedeId);
  return {
    resumen: resumenDeTaller(delTaller, tipos),
    entradas: entradasPorSemana(
      ingresos.filter((i) => i.sedeId === sedeId),
      hoy,
    ).map((e) => ({ semana: formatFecha(e.semana), entradas: e.entradas })),
    porTipo: resumenPorTipo(delTaller, tipos),
  };
}
