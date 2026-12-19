import type { TonoChip } from "@/components/shared";
import { diasEntre, sumarMeses } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { empleadosActivos } from "./plantilla";
import type { Curso, Empleado, Participacion } from "./tipos";

/*
 * Vigencias de las certificaciones y cobertura de la capacitación obligatoria
 * (decisiones 3, 7, 8 y 18 del sub-plan 16b). Un curso con vigencia es una
 * certificación: vale desde su última participación cumplida y vence a los
 * `vigenciaMeses`.
 */

/** Una certificación avisa cuando le quedan estos días o menos. */
export const DIAS_DE_AVISO_DE_VIGENCIA = 30;

export type EstadoDeVigencia = "VENCIDA" | "POR_VENCER" | "VIGENTE" | "SIN_VIGENCIA";

export const ETIQUETA_ESTADO_VIGENCIA: Record<EstadoDeVigencia, string> = {
  VENCIDA: "Vencida",
  POR_VENCER: "Por vencer",
  VIGENTE: "Vigente",
  SIN_VIGENCIA: "Sin vigencia",
};

export const TONO_ESTADO_VIGENCIA: Record<EstadoDeVigencia, TonoChip> = {
  VENCIDA: "rojo",
  POR_VENCER: "ambar",
  VIGENTE: "verde",
  SIN_VIGENCIA: "neutro",
};

/** La participación `CUMPLIDA` más reciente del par, o `undefined` si nunca la cumplió. */
export function ultimaCumplida(
  participaciones: readonly Participacion[],
  empleadoId: string,
  cursoId: string,
): Participacion | undefined {
  return participaciones
    .filter(
      (p) =>
        p.empleadoId === empleadoId &&
        p.cursoId === cursoId &&
        p.resultado === "CUMPLIDA",
    )
    .reduce<Participacion | undefined>(
      (ultima, p) => (!ultima || p.programadaPara > ultima.programadaPara ? p : ultima),
      undefined,
    );
}

/** Fecha programada más los meses de vigencia; `undefined` si el curso no vence. */
export function venceEl(
  curso: Pick<Curso, "vigenciaMeses">,
  participacion: Pick<Participacion, "programadaPara">,
): FechaISO | undefined {
  return curso.vigenciaMeses === undefined
    ? undefined
    : sumarMeses(participacion.programadaPara, curso.vigenciaMeses);
}

/** Vencida antes de hoy, por vencer de 0 a 30 días, vigente más allá; sin fecha, no vence. */
export function estadoDeVigencia(
  vence: FechaISO | undefined,
  hoy: FechaISO,
): EstadoDeVigencia {
  if (vence === undefined) return "SIN_VIGENCIA";
  const dias = diasEntre(hoy, vence);
  if (dias < 0) return "VENCIDA";
  return dias <= DIAS_DE_AVISO_DE_VIGENCIA ? "POR_VENCER" : "VIGENTE";
}

export type EstadoDeObligatoria = "COMPLETA" | "POR_VENCER" | "VENCIDA" | "PENDIENTE";

export const ETIQUETA_ESTADO_OBLIGATORIA: Record<EstadoDeObligatoria, string> = {
  COMPLETA: "Completa",
  POR_VENCER: ETIQUETA_ESTADO_VIGENCIA.POR_VENCER,
  VENCIDA: ETIQUETA_ESTADO_VIGENCIA.VENCIDA,
  PENDIENTE: "Pendiente",
};

export const TONO_ESTADO_OBLIGATORIA: Record<EstadoDeObligatoria, TonoChip> = {
  COMPLETA: "verde",
  POR_VENCER: TONO_ESTADO_VIGENCIA.POR_VENCER,
  VENCIDA: TONO_ESTADO_VIGENCIA.VENCIDA,
  PENDIENTE: "neutro",
};

/** Un par por vencer sigue completo hasta que vence (decisión 7). */
export function cuentaComoCompleta(estado: EstadoDeObligatoria): boolean {
  return estado === "COMPLETA" || estado === "POR_VENCER";
}

/** Cuántas obligatorias de la situación de un empleado cuentan como completas. */
export function completasDe(situacion: readonly SituacionDeCurso[]): number {
  return situacion.filter((s) => cuentaComoCompleta(s.estado)).length;
}

/** Los cursos que exige la cobertura: obligatorios y activos. */
export function cursosObligatorios(cursos: readonly Curso[]): Curso[] {
  return cursos.filter((curso) => curso.obligatorio && curso.activo);
}

export interface SituacionDeCurso {
  curso: Curso;
  estado: EstadoDeObligatoria;
  vence?: FechaISO;
}

/** Cómo tiene un empleado un curso: completo, por vencer, vencido o pendiente, con su vencimiento. */
export function situacionDelCurso(
  empleadoId: string,
  curso: Curso,
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): SituacionDeCurso {
  const cumplida = ultimaCumplida(participaciones, empleadoId, curso.id);
  if (!cumplida) return { curso, estado: "PENDIENTE" };
  const vence = venceEl(curso, cumplida);
  const vigencia = estadoDeVigencia(vence, hoy);
  const estado: EstadoDeObligatoria =
    vigencia === "VENCIDA" || vigencia === "POR_VENCER" ? vigencia : "COMPLETA";
  return { curso, estado, vence };
}

/** Por cada curso obligatorio activo, la situación del empleado. */
export function situacionDeEmpleado(
  empleado: Pick<Empleado, "id">,
  cursos: readonly Curso[],
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): SituacionDeCurso[] {
  return cursosObligatorios(cursos).map((curso) =>
    situacionDelCurso(empleado.id, curso, participaciones, hoy),
  );
}

/** Cuántos empleados activos tienen el curso completo (o por vencer). */
export function completosDelCurso(
  curso: Curso,
  empleados: readonly Empleado[],
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): number {
  return empleadosActivos(empleados).filter((empleado) =>
    cuentaComoCompleta(
      situacionDelCurso(empleado.id, curso, participaciones, hoy).estado,
    ),
  ).length;
}

export type CoberturaDeEmpleado = "COMPLETA" | "INCOMPLETA" | "CON_VENCIDAS";

export const ETIQUETA_COBERTURA_DE_EMPLEADO: Record<CoberturaDeEmpleado, string> = {
  COMPLETA: "Completa",
  INCOMPLETA: "Incompleta",
  CON_VENCIDAS: "Con vencidas",
};

export const TONO_COBERTURA_DE_EMPLEADO: Record<CoberturaDeEmpleado, TonoChip> = {
  COMPLETA: "verde",
  INCOMPLETA: "ambar",
  CON_VENCIDAS: "rojo",
};

/** Completa si cuenta todos sus obligatorios; con vencidas si alguno venció; si no, incompleta. */
export function coberturaDeEmpleado(
  situacion: readonly SituacionDeCurso[],
): CoberturaDeEmpleado {
  if (situacion.every((s) => cuentaComoCompleta(s.estado))) return "COMPLETA";
  return situacion.some((s) => s.estado === "VENCIDA") ? "CON_VENCIDAS" : "INCOMPLETA";
}

export interface Cobertura {
  /** Empleados activos por cursos obligatorios activos. */
  obligatorias: number;
  /** Pares con la certificación completa o por vencer. */
  completas: number;
}

/** Capacitación obligatoria completada de los empleados activos (decisión 7). */
export function coberturaObligatoria(
  empleados: readonly Empleado[],
  cursos: readonly Curso[],
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): Cobertura {
  const activos = empleadosActivos(empleados);
  const completas = activos.reduce(
    (total, empleado) =>
      total + completasDe(situacionDeEmpleado(empleado, cursos, participaciones, hoy)),
    0,
  );
  return { obligatorias: activos.length * cursosObligatorios(cursos).length, completas };
}

export interface CertificacionPorVencer {
  empleado: Empleado;
  curso: Curso;
  participacion: Participacion;
  vence: FechaISO;
  estado: "POR_VENCER" | "VENCIDA";
  /** Días de hoy al vencimiento: negativos si ya venció. */
  dias: number;
}

/**
 * Las certificaciones por vencer y vencidas de los empleados activos, en todo
 * curso activo con vigencia (obligatorio u optativo, decisión 18), sobre su
 * última cumplida; de la más vencida a la más lejana.
 */
export function certificacionesPorVencer(
  empleados: readonly Empleado[],
  cursos: readonly Curso[],
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): CertificacionPorVencer[] {
  const conVigencia = cursos.filter(
    (curso) => curso.activo && curso.vigenciaMeses !== undefined,
  );
  return empleadosActivos(empleados)
    .flatMap((empleado) =>
      conVigencia.flatMap((curso): CertificacionPorVencer[] => {
        const participacion = ultimaCumplida(participaciones, empleado.id, curso.id);
        const vence = participacion && venceEl(curso, participacion);
        if (!participacion || vence === undefined) return [];
        const estado = estadoDeVigencia(vence, hoy);
        if (estado !== "POR_VENCER" && estado !== "VENCIDA") return [];
        return [
          { empleado, curso, participacion, vence, estado, dias: diasEntre(hoy, vence) },
        ];
      }),
    )
    .sort((a, b) => a.dias - b.dias);
}

/** Rótulo de un curso según si es obligatorio u optativo. */
export function tipoDeCurso(curso: Pick<Curso, "obligatorio">): string {
  return curso.obligatorio ? "Obligatorio" : "Optativo";
}

/** Un curso con vigencia se rotula así (decisión 3). */
export const ROTULO_CERTIFICACION = "Certificación";
