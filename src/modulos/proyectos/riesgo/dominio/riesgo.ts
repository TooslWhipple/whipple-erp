import {
  ETIQUETA_ESTATUS_ACTIVO,
  esComponente,
  estaEnTaller,
  tarifaDeActivo,
  tipoDe,
  type Activo,
  type EstatusEnTaller,
  type FilaTaller,
  type TipoDeEquipo,
} from "@/modulos/mantenimiento";
import { redondearCentavos, sumar } from "@/nucleo/dinero";

import type { ServicioContratado } from "../../servicios/dominio/tipos";

/*
 * Riesgo económico del equipo detenido (decisión 6 del sub-plan 16): la renta
 * diaria que deja de cobrarse por cada equipo en un taller. La tarifa sale de
 * `tarifaDeActivo`, la misma regla del riesgo diario de Talleres. Vive fuera
 * del índice de `proyectos` porque lee `mantenimiento` (decisión 9).
 */

/** Días del equivalente mensual. */
export const DIAS_EQUIVALENTES = 30;

/** Partidas que se grafican; la tabla las trae todas. */
export const PARTIDAS_EN_GRAFICA = 10;

/** Los tres estatus de un equipo detenido en un taller, más el disponible sin rentar. */
export type EstatusDeRiesgo = EstatusEnTaller | "DISPONIBLE";

export const ETIQUETA_ESTATUS_DE_RIESGO: Readonly<Record<EstatusDeRiesgo, string>> = {
  EN_TALLER: ETIQUETA_ESTATUS_ACTIVO.EN_TALLER,
  POR_DIAGNOSTICAR: ETIQUETA_ESTATUS_ACTIVO.POR_DIAGNOSTICAR,
  DIAGNOSTICADO: ETIQUETA_ESTATUS_ACTIVO.DIAGNOSTICADO,
  DISPONIBLE: "Disponible sin rentar",
};

export interface EquipoEnRiesgo {
  activo: Activo;
  tarifa: number;
  estatus: EstatusDeRiesgo;
  zona: string;
  /** El nombre del tipo de equipo. */
  partida: string;
  /** Días de estancia, si está en un taller. */
  dias?: number;
  /** El servicio que liga el equipo, si alguno lo hace. */
  servicioId?: string;
}

/**
 * Los equipos completos en un taller (las piezas sueltas no cuentan) y, si se
 * pide, los disponibles con tarifa; solo de `zona` si se da.
 */
export function equiposEnRiesgo({
  filas,
  activos,
  tipos,
  servicios,
  incluirDisponible,
  zona,
}: {
  filas: readonly FilaTaller[];
  activos: readonly Activo[];
  tipos: readonly TipoDeEquipo[];
  servicios: readonly Pick<ServicioContratado, "id" | "activoIds">[];
  incluirDisponible: boolean;
  zona?: string;
}): EquipoEnRiesgo[] {
  const servicioDe = new Map(
    servicios.flatMap((s) => s.activoIds.map((activoId) => [activoId, s.id] as const)),
  );
  const equipo = (
    activo: Activo,
    estatus: EstatusDeRiesgo,
    dias?: number,
  ): EquipoEnRiesgo => {
    const servicioId = servicioDe.get(activo.id);
    return {
      activo,
      tarifa: tarifaDeActivo(activo, tipos),
      estatus,
      zona: activo.zona,
      partida: tipoDe(tipos, activo.tipoClave).nombre,
      ...(dias === undefined ? {} : { dias }),
      ...(servicioId ? { servicioId } : {}),
    };
  };
  const detenidos = filas.flatMap((fila) => {
    const { activo } = fila;
    return !esComponente(activo) && estaEnTaller(activo)
      ? [equipo(activo, activo.estatus, fila.dias)]
      : [];
  });
  const disponibles = incluirDisponible
    ? activos
        .filter((a) => a.estatus === "DISPONIBLE" && !esComponente(a))
        .map((a) => equipo(a, "DISPONIBLE"))
        .filter((e) => e.tarifa > 0)
    : [];
  return [...detenidos, ...disponibles].filter((e) => !zona || e.zona === zona);
}

export interface BarraDeRiesgo {
  clave: string;
  monto: number;
  equipos: number;
  /** Fracción del total del resumen. */
  participacion: number;
}

export interface ResumenDeRiesgo {
  /** Equipos detenidos en taller (sin los disponibles). */
  detenidos: number;
  /** Renta diaria del equipo detenido. */
  diario: number;
  treintaDias: number;
  porEstatus: Readonly<Record<EstatusEnTaller, number>>;
  /** Renta diaria de los disponibles con tarifa (cero si no se incluyeron). */
  disponibleSinRentar: number;
  /** Lo que suman las barras: el diario más lo disponible incluido. */
  total: number;
  /** De mayor a menor; suman `total`. */
  porZona: BarraDeRiesgo[];
  /** De mayor a menor; suman `total`. */
  porPartida: BarraDeRiesgo[];
  /** Las `PARTIDAS_EN_GRAFICA` partidas mayores. */
  masAltas: BarraDeRiesgo[];
}

/** Los equipos detenidos en taller, sin los disponibles. */
function soloDetenidos(equipos: readonly EquipoEnRiesgo[]): EquipoEnRiesgo[] {
  return equipos.filter((e) => e.estatus !== "DISPONIBLE");
}

function montoDe(equipos: readonly EquipoEnRiesgo[]): number {
  return sumar(equipos.map((e) => e.tarifa));
}

/** El riesgo diario llevado a `DIAS_EQUIVALENTES` días. */
export function equivalenteMensual(diario: number): number {
  return redondearCentavos(diario * DIAS_EQUIVALENTES);
}

function agrupar(
  equipos: readonly EquipoEnRiesgo[],
  clave: (equipo: EquipoEnRiesgo) => string,
  total: number,
): BarraDeRiesgo[] {
  const grupos = new Map<string, EquipoEnRiesgo[]>();
  for (const equipo of equipos) {
    const k = clave(equipo);
    grupos.set(k, [...(grupos.get(k) ?? []), equipo]);
  }
  return [...grupos.entries()]
    .map(([k, delGrupo]) => {
      const monto = montoDe(delGrupo);
      return {
        clave: k,
        monto,
        equipos: delGrupo.length,
        participacion: total > 0 ? monto / total : 0,
      };
    })
    .sort((a, b) => b.monto - a.monto || a.clave.localeCompare(b.clave));
}

/** Los indicadores y las barras del riesgo. */
export function resumenDeRiesgo(equipos: readonly EquipoEnRiesgo[]): ResumenDeRiesgo {
  const detenidos = soloDetenidos(equipos);
  const diario = montoDe(detenidos);
  const disponibleSinRentar = montoDe(equipos.filter((e) => e.estatus === "DISPONIBLE"));
  const total = sumar([diario, disponibleSinRentar]);
  const porPartida = agrupar(equipos, (e) => e.partida, total);
  const deEstatus = (estatus: EstatusEnTaller) =>
    montoDe(detenidos.filter((e) => e.estatus === estatus));
  return {
    detenidos: detenidos.length,
    diario,
    treintaDias: equivalenteMensual(diario),
    porEstatus: {
      EN_TALLER: deEstatus("EN_TALLER"),
      POR_DIAGNOSTICAR: deEstatus("POR_DIAGNOSTICAR"),
      DIAGNOSTICADO: deEstatus("DIAGNOSTICADO"),
    },
    disponibleSinRentar,
    total,
    porZona: agrupar(equipos, (e) => e.zona, total),
    porPartida,
    masAltas: porPartida.slice(0, PARTIDAS_EN_GRAFICA),
  };
}

export interface RiesgoDeServicio {
  /** `undefined` en la fila «Sin servicio ligado». */
  servicioId?: string;
  equipos: number;
  diario: number;
  treintaDias: number;
}

/**
 * El riesgo del equipo detenido por servicio que lo liga, de mayor a menor,
 * con la fila «Sin servicio ligado» al final. Sin equipo detenido, vacío.
 */
export function riesgoPorServicio(
  equipos: readonly EquipoEnRiesgo[],
  servicios: readonly Pick<ServicioContratado, "id">[],
): RiesgoDeServicio[] {
  const detenidos = soloDetenidos(equipos);
  if (detenidos.length === 0) return [];
  const fila = (suyos: readonly EquipoEnRiesgo[]) => {
    const diario = montoDe(suyos);
    return { equipos: suyos.length, diario, treintaDias: equivalenteMensual(diario) };
  };
  const ligados = servicios
    .map((servicio) => ({
      servicioId: servicio.id,
      ...fila(detenidos.filter((e) => e.servicioId === servicio.id)),
    }))
    .filter((f) => f.equipos > 0)
    .sort((a, b) => b.diario - a.diario);
  return [...ligados, fila(detenidos.filter((e) => e.servicioId === undefined))];
}
