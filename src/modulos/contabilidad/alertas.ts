import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { sumarDias } from "@/nucleo/fechas";
import { formatFecha, formatMesAnio } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  DIAS_EN_RIESGO,
  estadoDeCumplimiento,
  fechaLimiteDe,
  inicioDeObligacion,
  periodosConVencimientoEntre,
} from "./dominio/cumplimiento";
import type { Cumplimiento, Obligacion } from "./dominio/tipos";

const REGLA = "contabilidad.obligacion-por-vencer";

/** Texto del periodo: "dic 2026" en las mensuales y el año en las anuales. */
function etiquetaDePeriodo(obligacion: Obligacion, periodo: string): string {
  return obligacion.periodicidad === "ANUAL" ? periodo : formatMesAnio(periodo);
}

/**
 * Periodos de obligaciones sin cumplir que vencen en `DIAS_EN_RIESGO` días o
 * menos (ATENCION) o ya están atrasados (URGENTE), con el mismo umbral que el
 * semáforo de Cumplimiento. Las obligaciones fiscales no son de sucursal.
 */
export function alertasObligaciones(
  obligaciones: readonly Obligacion[],
  cumplimientos: readonly Cumplimiento[],
  hoy: FechaISO,
): Alerta[] {
  const registros = new Map(
    cumplimientos.map((c) => [`${c.obligacionId}:${c.periodo}`, c]),
  );
  return obligaciones.flatMap((obligacion) =>
    periodosConVencimientoEntre(
      obligacion,
      inicioDeObligacion(obligacion),
      sumarDias(hoy, DIAS_EN_RIESGO),
    ).flatMap((periodo): Alerta[] => {
      const estado = estadoDeCumplimiento(
        registros.get(`${obligacion.id}:${periodo}`),
        obligacion,
        periodo,
        hoy,
      );
      if (estado !== "EN_RIESGO" && estado !== "ATRASADA") {
        return [];
      }
      const limite = fechaLimiteDe(obligacion, periodo);
      return [
        {
          id: `${REGLA}:${obligacion.id}:${periodo}`,
          regla: REGLA,
          etiquetaRegla: "Obligaciones fiscales por vencer",
          modulo: "contabilidad",
          severidad: estado === "ATRASADA" ? "URGENTE" : "ATENCION",
          titulo: `${obligacion.nombre} · ${etiquetaDePeriodo(obligacion, periodo)}`,
          detalle:
            estado === "ATRASADA"
              ? `Atrasada: debió presentarse el ${formatFecha(limite)}.`
              : `Vence el ${formatFecha(limite)}.`,
          fecha: limite,
          ruta: "/contabilidad/cumplimiento",
          permiso: "contabilidad.cumplimiento.ver",
        },
      ];
    }),
  );
}

/** Lo que carga el manifiesto: las obligaciones de la empresa y sus presentaciones. */
export async function alertasDeContabilidad(): Promise<Alerta[]> {
  const { repoObligaciones, repoCumplimientos } = await import("./datos/repositorios");
  const [obligaciones, cumplimientos] = await Promise.all([
    repoObligaciones.listar(),
    repoCumplimientos.listar(),
  ]);
  return alertasObligaciones(obligaciones, cumplimientos, contextoDatos().hoy);
}
