import type { TonoChip, TonoKpi } from "@/components/shared";
import { inicioDeMes, mesDe, mesesDelPeriodo, sumarMeses } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { agruparPorNombre } from "./plantilla";
import type {
  CausaDeIncumplimiento,
  Empleado,
  Participacion,
  ResultadoDeParticipacion,
} from "./tipos";

/*
 * Cumplimiento de la capacitación (decisiones 4 a 6 del sub-plan 16b, de la
 * captura `p06-2`): mide lo resuelto, cumplidas entre cumplidas más no
 * cumplidas; lo programado a futuro y lo «por registrar» quedan aparte.
 */

/** Por debajo de esta fracción, el cumplimiento va en rojo. */
export const UMBRAL_DE_CUMPLIMIENTO = 0.7;

/** Meses que cubren las gráficas y los indicadores, contando el en curso. */
export const MESES_DE_CUMPLIMIENTO = 6;

/** Causas de incumplimiento; en empate gana la que va primero. */
export const CAUSAS: readonly CausaDeIncumplimiento[] = [
  "REPROGRAMACION",
  "CARGA_DE_TRABAJO",
  "INCAPACIDAD_O_PERMISO",
  "SIN_AVISO",
  "OTRA",
];

export const ETIQUETA_CAUSA: Record<CausaDeIncumplimiento, string> = {
  REPROGRAMACION: "Reprogramación",
  CARGA_DE_TRABAJO: "Carga de trabajo",
  INCAPACIDAD_O_PERMISO: "Incapacidad o permiso",
  SIN_AVISO: "Sin aviso",
  OTRA: "Otra",
};

export const RESULTADOS: readonly ResultadoDeParticipacion[] = [
  "CUMPLIDA",
  "NO_CUMPLIDA",
];

export const ETIQUETA_RESULTADO: Record<ResultadoDeParticipacion, string> = {
  CUMPLIDA: "Cumplida",
  NO_CUMPLIDA: "No cumplida",
};

export type EstadoDeParticipacion =
  ResultadoDeParticipacion | "POR_REGISTRAR" | "PROGRAMADA";

export const ESTADOS_DE_PARTICIPACION: readonly EstadoDeParticipacion[] = [
  "PROGRAMADA",
  "POR_REGISTRAR",
  ...RESULTADOS,
];

export const ETIQUETA_ESTADO_PARTICIPACION: Record<EstadoDeParticipacion, string> = {
  PROGRAMADA: "Programada",
  POR_REGISTRAR: "Por registrar",
  ...ETIQUETA_RESULTADO,
};

export const TONO_ESTADO_PARTICIPACION: Record<EstadoDeParticipacion, TonoChip> = {
  PROGRAMADA: "azul",
  POR_REGISTRAR: "ambar",
  CUMPLIDA: "verde",
  NO_CUMPLIDA: "rojo",
};

/** Sin resultado: «por registrar» si su fecha ya pasó, «programada» si es de hoy o futura. */
export function estadoDeParticipacion(
  participacion: Pick<Participacion, "resultado" | "programadaPara">,
  hoy: FechaISO,
): EstadoDeParticipacion {
  if (participacion.resultado) return participacion.resultado;
  return participacion.programadaPara < hoy ? "POR_REGISTRAR" : "PROGRAMADA";
}

/** Sin resultado y con su fecha ya llegada: su resultado se puede registrar. */
export function sePuedeRegistrar(
  participacion: Pick<Participacion, "resultado" | "programadaPara">,
  hoy: FechaISO,
): boolean {
  return participacion.resultado === undefined && participacion.programadaPara <= hoy;
}

/** Primer día del periodo: el inicio del mes de hace `MESES_DE_CUMPLIMIENTO - 1` meses. */
export function inicioDelPeriodo(hoy: FechaISO): FechaISO {
  return inicioDeMes(sumarMeses(hoy, -(MESES_DE_CUMPLIMIENTO - 1)));
}

/** Las del periodo (desde su inicio hasta hoy) y, aparte, las futuras; lo anterior queda fuera. */
export function participacionesDelPeriodo(
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): { delPeriodo: Participacion[]; futuras: Participacion[] } {
  const desde = inicioDelPeriodo(hoy);
  return {
    delPeriodo: participaciones.filter(
      (p) => p.programadaPara >= desde && p.programadaPara <= hoy,
    ),
    futuras: participaciones.filter((p) => p.programadaPara > hoy),
  };
}

export interface Cumplimiento {
  cumplidas: number;
  noCumplidas: number;
  /** Fracción de cumplidas entre resueltas, o `null` sin ninguna resuelta. */
  porcentaje: number | null;
}

/** Cumplidas, no cumplidas y su fracción: la única fórmula del cumplimiento. */
function cumplimientoDe(participaciones: readonly Participacion[]): Cumplimiento {
  const cumplidas = participaciones.filter((p) => p.resultado === "CUMPLIDA").length;
  const noCumplidas = participaciones.filter((p) => p.resultado === "NO_CUMPLIDA").length;
  const resueltas = cumplidas + noCumplidas;
  return {
    cumplidas,
    noCumplidas,
    porcentaje: resueltas === 0 ? null : cumplidas / resueltas,
  };
}

export interface ResumenDeCumplimiento extends Cumplimiento {
  /** Todas las participaciones recibidas. */
  total: number;
  porRegistrar: number;
  /** Sin resultado y de hoy o futuras. */
  programadas: number;
}

/** Totales por estado y el porcentaje de lo resuelto. */
export function resumenDeCumplimiento(
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): ResumenDeCumplimiento {
  const estados = participaciones.map((p) => estadoDeParticipacion(p, hoy));
  return {
    ...cumplimientoDe(participaciones),
    total: participaciones.length,
    porRegistrar: estados.filter((e) => e === "POR_REGISTRAR").length,
    programadas: estados.filter((e) => e === "PROGRAMADA").length,
  };
}

/** La causa más frecuente entre las no cumplidas; en empate, la primera de `CAUSAS`. */
export function causaPrincipal(
  participaciones: readonly Participacion[],
): CausaDeIncumplimiento | undefined {
  let principal: CausaDeIncumplimiento | undefined;
  let mayor = 0;
  for (const causa of CAUSAS) {
    const veces = participaciones.filter(
      (p) => p.resultado === "NO_CUMPLIDA" && p.causa === causa,
    ).length;
    if (veces > mayor) {
      principal = causa;
      mayor = veces;
    }
  }
  return principal;
}

export interface CumplimientoDeMes extends Cumplimiento {
  /** "AAAA-MM". */
  mes: string;
}

/** Un renglón por cada mes del periodo, también los vacíos. */
export function cumplimientoPorMes(
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): CumplimientoDeMes[] {
  return mesesDelPeriodo(inicioDelPeriodo(hoy), hoy).map((mes) => ({
    mes,
    ...cumplimientoDe(participaciones.filter((p) => mesDe(p.programadaPara) === mes)),
  }));
}

export interface CumplimientoDeGrupo extends Cumplimiento {
  clave: string;
  nombre: string;
  total: number;
}

function cumplimientoPorCampo(
  participaciones: readonly Participacion[],
  empleados: readonly Empleado[],
  campo: (empleado: Empleado) => string,
): CumplimientoDeGrupo[] {
  const porId = new Map(empleados.map((empleado) => [empleado.id, empleado]));
  const conEmpleado = participaciones.flatMap((participacion) => {
    const empleado = porId.get(participacion.empleadoId);
    return empleado ? [{ participacion, nombre: campo(empleado) }] : [];
  });
  return agruparPorNombre(conEmpleado, (fila) => fila.nombre).map((grupo) => ({
    clave: grupo.clave,
    nombre: grupo.nombre,
    total: grupo.filas.length,
    ...cumplimientoDe(grupo.filas.map((fila) => fila.participacion)),
  }));
}

/** Por zona del empleado, en orden alfabético. */
export function cumplimientoPorZona(
  participaciones: readonly Participacion[],
  empleados: readonly Empleado[],
): CumplimientoDeGrupo[] {
  return cumplimientoPorCampo(participaciones, empleados, (e) => e.zona).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );
}

/** Por departamento, de menor a mayor cumplimiento; los que no tienen resultados, al final. */
export function cumplimientoPorDepartamento(
  participaciones: readonly Participacion[],
  empleados: readonly Empleado[],
): CumplimientoDeGrupo[] {
  return cumplimientoPorCampo(participaciones, empleados, (e) => e.departamento).sort(
    (a, b) => {
      if (a.porcentaje === null || b.porcentaje === null) {
        return Number(a.porcentaje === null) - Number(b.porcentaje === null);
      }
      return a.porcentaje - b.porcentaje;
    },
  );
}

export interface Tendencia {
  /** El último mes completo con resultados: "AAAA-MM". */
  mes: string;
  porcentaje: number;
  /** Contra el mes anterior, en fracción; `null` si el anterior no tiene resultados. */
  diferencia: number | null;
}

/** El cumplimiento del último mes completo con resultados y su variación contra el anterior. */
export function tendencia(
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): Tendencia | null {
  const delMes = (mes: string) =>
    cumplimientoDe(participaciones.filter((p) => mesDe(p.programadaPara) === mes))
      .porcentaje;
  const mesEnCurso = mesDe(hoy);
  const completos = [
    ...new Set(
      participaciones
        .map((p) => mesDe(p.programadaPara))
        .filter((mes) => mes < mesEnCurso),
    ),
  ].sort((a, b) => b.localeCompare(a));
  const conResultados = completos.flatMap((mes) => {
    const porcentaje = delMes(mes);
    return porcentaje === null ? [] : [{ mes, porcentaje }];
  });
  const [ultimo] = conResultados;
  if (!ultimo) return null;
  const anterior = delMes(mesDe(sumarMeses(`${ultimo.mes}-01`, -1)));
  return {
    ...ultimo,
    diferencia: anterior === null ? null : ultimo.porcentaje - anterior,
  };
}

export type NivelDeCumplimiento = "ROJO" | "OK" | "SIN_DATO";

/** Rojo por debajo del umbral; sin dato si no hay nada resuelto. */
export function nivelDeCumplimiento(porcentaje: number | null): NivelDeCumplimiento {
  if (porcentaje === null) return "SIN_DATO";
  return porcentaje < UMBRAL_DE_CUMPLIMIENTO ? "ROJO" : "OK";
}

export const TONO_NIVEL_DE_CUMPLIMIENTO: Record<NivelDeCumplimiento, TonoChip> = {
  ROJO: "rojo",
  OK: "verde",
  SIN_DATO: "neutro",
};

/** El tono de la tarjeta «Cumplidas»: el mismo nivel que pinta el chip, en el vocabulario de `KpiCard`. */
export const TONO_KPI_NIVEL_DE_CUMPLIMIENTO: Record<NivelDeCumplimiento, TonoKpi> = {
  ROJO: "peligro",
  OK: "positivo",
  SIN_DATO: "neutro",
};
