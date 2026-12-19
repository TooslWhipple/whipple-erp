import { anioDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { porId } from "../dominio/activos";
import { estadoVisible } from "../dominio/ordenes";
import { MESES, numeroDeMes } from "../dominio/preventivo";
import type {
  CentroDeMantenimiento,
  EstadoVisibleOrden,
  OrdenDeMantenimiento,
  PlanPreventivo,
} from "../dominio/tipos";

/** Un mes de un plan en la matriz: si toca y, si ya tiene, el estado de su orden. */
export interface MesDelPlan {
  mes: number;
  toca: boolean;
  estado?: EstadoVisibleOrden;
}

export interface FilaPrograma {
  plan: PlanPreventivo;
  centro: CentroDeMantenimiento;
  meses: MesDelPlan[];
}

/** Matriz del programa preventivo de un año: un renglón por plan, una columna por mes. */
export function matrizDelPrograma(
  planes: readonly PlanPreventivo[],
  centros: readonly CentroDeMantenimiento[],
  ordenes: readonly OrdenDeMantenimiento[],
  anio: number,
  hoy: FechaISO,
): FilaPrograma[] {
  return planes
    .map((plan) => {
      const delPlan = ordenes.filter(
        (o) => o.planId === plan.id && anioDe(o.fechaProgramada) === anio,
      );
      return {
        plan,
        centro: porId(centros, plan.centroId, "Centro"),
        meses: MESES.map((mes) => {
          const orden = delPlan.find((o) => numeroDeMes(o.fechaProgramada) === mes);
          return {
            mes,
            toca: plan.meses.includes(mes),
            ...(orden ? { estado: estadoVisible(orden, hoy) } : {}),
          };
        }),
      };
    })
    .sort((a, b) => a.plan.titulo.localeCompare(b.plan.titulo, "es"));
}

/** Costo estimado del programa en el año: cada plan activo por los meses en que toca. */
export function costoDelPrograma(filas: readonly FilaPrograma[]): number {
  return filas
    .filter((f) => f.plan.activo)
    .reduce((suma, f) => suma + f.plan.costoEstimado * f.plan.meses.length, 0);
}
