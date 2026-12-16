import { mesDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { OrdenDeMantenimiento, PlanPreventivo } from "./tipos";

/*
 * Programa preventivo (decisión 9): cada año solo se asignan el mes y el
 * recurso; la tarea diaria crea la orden del mes de cada plan activo.
 */

/** Día del mes en que se programa una orden preventiva generada. */
export const DIA_DE_PREVENTIVO = 10;

export const MESES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export const ETIQUETA_MES_CORTO: readonly string[] = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

/** Número de mes (1 a 12) de una fecha. */
export function numeroDeMes(fecha: FechaISO): number {
  return Number(fecha.slice(5, 7));
}

/** El día 10 del mes de hoy o, si ya pasó, hoy. */
export function fechaDePreventivo(hoy: FechaISO): FechaISO {
  const dia10 = `${mesDe(hoy)}-${String(DIA_DE_PREVENTIVO).padStart(2, "0")}`;
  return dia10 < hoy ? hoy : dia10;
}

/** `true` si el plan toca en el mes de la fecha. */
export function planTocaEnMes(
  plan: Pick<PlanPreventivo, "activo" | "meses">,
  fecha: FechaISO,
): boolean {
  return plan.activo && plan.meses.includes(numeroDeMes(fecha));
}

/**
 * Planes activos que tocan en el mes de hoy y aún no tienen orden de ese mes.
 * Cualquier orden del plan en el mes cuenta, también una cancelada: lo que
 * alguien canceló no se vuelve a generar.
 */
export function planesPorGenerar(
  planes: readonly PlanPreventivo[],
  ordenes: readonly Pick<OrdenDeMantenimiento, "planId" | "fechaProgramada">[],
  hoy: FechaISO,
): PlanPreventivo[] {
  const mes = mesDe(hoy);
  const conOrden = new Set(
    ordenes
      .filter((o) => mesDe(o.fechaProgramada) === mes)
      .flatMap((o) => o.planId ?? []),
  );
  return planes.filter((plan) => planTocaEnMes(plan, hoy) && !conOrden.has(plan.id));
}

/** La orden programada que genera un plan (sin folio ni sucursal: los pone quien la guarda). */
export type OrdenDePlan = Omit<
  OrdenDeMantenimiento,
  "id" | "creadoEn" | "actualizadoEn" | "sucursalId" | "folio"
>;

/** Datos de la orden del mes de un plan; `equipo` es el texto del equipo o del centro. */
export function ordenDePlan(
  plan: PlanPreventivo,
  equipo: string,
  hoy: FechaISO,
): OrdenDePlan {
  return {
    centroId: plan.centroId,
    ...(plan.activoId ? { activoId: plan.activoId } : {}),
    equipo,
    titulo: plan.titulo,
    descripcion: `Preventivo programado por el plan «${plan.titulo}».`,
    tipo: "PREVENTIVO",
    categoria: plan.categoria,
    estatus: "PROGRAMADA",
    ...(plan.proveedorId ? { proveedorId: plan.proveedorId } : {}),
    ...(plan.sedeId ? { sedeId: plan.sedeId } : {}),
    fechaProgramada: fechaDePreventivo(hoy),
    costoEstimado: plan.costoEstimado,
    evidenciaAntes: [],
    evidenciaDespues: [],
    planId: plan.id,
  };
}

/** Meses válidos de un plan, sin repetir y en orden; `null` si alguno no es un mes. */
export function normalizarMeses(meses: readonly number[]): number[] | null {
  if (meses.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) return null;
  return [...new Set(meses)].sort((a, b) => a - b);
}
