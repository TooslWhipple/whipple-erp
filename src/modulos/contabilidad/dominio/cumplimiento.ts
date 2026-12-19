import type { TonoChip } from "@/components/shared";
import {
  diasEntre,
  finDeMes,
  mesDe,
  sumarDiasHabiles,
  sumarMeses,
} from "@/nucleo/fechas";
import { formatMesAnio } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { Cumplimiento, Obligacion, Periodicidad } from "./tipos";

/*
 * Semáforo de cumplimiento fiscal con la regla del semáforo de cumplimiento:
 * la fecha límite más los días de gracia en
 * días hábiles; faltan más de 3 días, a tiempo; de 0 a 3, en riesgo;
 * negativos, atrasada; presentada, cumplida.
 */

export type EstadoCumplimiento = "CUMPLIDA" | "A_TIEMPO" | "EN_RIESGO" | "ATRASADA";

export const ESTADOS_CUMPLIMIENTO: readonly EstadoCumplimiento[] = [
  "CUMPLIDA",
  "A_TIEMPO",
  "EN_RIESGO",
  "ATRASADA",
];

export const ETIQUETA_ESTADO_CUMPLIMIENTO: Record<EstadoCumplimiento, string> = {
  CUMPLIDA: "Cumplida",
  A_TIEMPO: "A tiempo",
  EN_RIESGO: "En riesgo",
  ATRASADA: "Atrasada",
};

export const TONO_ESTADO_CUMPLIMIENTO: Record<EstadoCumplimiento, TonoChip> = {
  CUMPLIDA: "verde",
  A_TIEMPO: "azul",
  EN_RIESGO: "ambar",
  ATRASADA: "rojo",
};

export const ETIQUETA_PERIODICIDAD: Record<Periodicidad, string> = {
  MENSUAL: "Mensual",
  ANUAL: "Anual",
};

/** Días que faltan para el límite a partir de los cuales ya no está en riesgo. */
export const DIAS_EN_RIESGO = 3;

function dosDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

/** El día `dia` del mes, recortado al último día si el mes es más corto. */
function diaDelMes(anio: number, mes: number, dia: number): FechaISO {
  const primero = `${anio}-${dosDigitos(mes)}-01`;
  const ultimo = Number(finDeMes(primero).slice(8, 10));
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(Math.min(dia, ultimo))}`;
}

/**
 * Fecha límite sin gracia: una mensual vence el mes siguiente a su periodo
 * ("AAAA-MM"); una anual, en su `mesLimite` del año siguiente ("AAAA").
 */
function fechaLimiteBase(obligacion: Obligacion, periodo: string): FechaISO {
  if (obligacion.periodicidad === "ANUAL") {
    return diaDelMes(
      Number(periodo.slice(0, 4)) + 1,
      obligacion.mesLimite,
      obligacion.diaLimite,
    );
  }
  const siguiente = sumarMeses(`${periodo}-01`, 1);
  return diaDelMes(
    Number(siguiente.slice(0, 4)),
    Number(siguiente.slice(5, 7)),
    obligacion.diaLimite,
  );
}

/** Fecha límite efectiva del periodo: la base más los días de gracia hábiles. */
export function fechaLimiteDe(obligacion: Obligacion, periodo: string): FechaISO {
  return sumarDiasHabiles(fechaLimiteBase(obligacion, periodo), obligacion.diasGracia);
}

/** Días naturales de `hoy` al límite efectivo: negativos si ya pasó. */
export function diasParaVencer(
  obligacion: Obligacion,
  periodo: string,
  hoy: FechaISO,
): number {
  return diasEntre(hoy, fechaLimiteDe(obligacion, periodo));
}

/** Estado de un periodo; sin cumplimiento (o sin fecha de presentación) está pendiente. */
export function estadoDeCumplimiento(
  cumplimiento: Pick<Cumplimiento, "fechaPresentacion"> | undefined,
  obligacion: Obligacion,
  periodo: string,
  hoy: FechaISO,
): EstadoCumplimiento {
  if (cumplimiento?.fechaPresentacion) {
    return "CUMPLIDA";
  }
  const dias = diasParaVencer(obligacion, periodo, hoy);
  if (dias > DIAS_EN_RIESGO) return "A_TIEMPO";
  if (dias >= 0) return "EN_RIESGO";
  return "ATRASADA";
}

export interface ResumenCumplimiento {
  total: number;
  cumplidas: number;
  aTiempo: number;
  enRiesgo: number;
  atrasadas: number;
  /** Fracción cumplida del total; cero sin obligaciones. */
  avance: number;
}

/** Campo del resumen que cuenta cada estado. */
const CAMPO_DEL_ESTADO: Record<
  EstadoCumplimiento,
  "cumplidas" | "aTiempo" | "enRiesgo" | "atrasadas"
> = {
  CUMPLIDA: "cumplidas",
  A_TIEMPO: "aTiempo",
  EN_RIESGO: "enRiesgo",
  ATRASADA: "atrasadas",
};

export function resumenDeCumplimiento(
  estados: readonly EstadoCumplimiento[],
): ResumenCumplimiento {
  const contar = (estado: EstadoCumplimiento) =>
    estados.filter((e) => e === estado).length;
  const cumplidas = contar("CUMPLIDA");
  return {
    total: estados.length,
    cumplidas,
    aTiempo: contar("A_TIEMPO"),
    enRiesgo: contar("EN_RIESGO"),
    atrasadas: contar("ATRASADA"),
    avance: estados.length === 0 ? 0 : cumplidas / estados.length,
  };
}

/** Cuántas obligaciones del resumen están en `estado`. */
export function conteoDelEstado(
  resumen: ResumenCumplimiento,
  estado: EstadoCumplimiento,
): number {
  return resumen[CAMPO_DEL_ESTADO[estado]];
}

/** Desde cuándo aplica la obligación: no se deben periodos que vencieron antes de darla de alta. */
export function inicioDeObligacion(obligacion: Obligacion): FechaISO {
  return obligacion.creadoEn.slice(0, 10);
}

/**
 * Periodos de la obligación cuyo límite efectivo cae en [`desde`, `hasta`],
 * del más antiguo al más reciente.
 */
export function periodosConVencimientoEntre(
  obligacion: Obligacion,
  desde: FechaISO,
  hasta: FechaISO,
): string[] {
  const candidatos: string[] = [];
  if (obligacion.periodicidad === "ANUAL") {
    for (
      let anio = Number(desde.slice(0, 4)) - 2;
      anio <= Number(hasta.slice(0, 4));
      anio++
    ) {
      candidatos.push(String(anio));
    }
  } else {
    // La gracia puede llevar el límite a otro mes: se revisa con holgura.
    for (let mes = mesDe(sumarMeses(desde, -3)); mes <= mesDe(hasta);) {
      candidatos.push(mes);
      mes = mesDe(sumarMeses(`${mes}-01`, 1));
    }
  }
  return candidatos.filter((periodo) => {
    const limite = fechaLimiteDe(obligacion, periodo);
    return limite >= desde && limite <= hasta;
  });
}

/** "2026-11" -> "nov 2026"; "2025" -> "Ejercicio 2025". */
export function etiquetaPeriodo(periodo: string): string {
  return periodo.length === 4 ? `Ejercicio ${periodo}` : formatMesAnio(periodo);
}
