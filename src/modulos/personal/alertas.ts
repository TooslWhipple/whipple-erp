import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad, formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { Curso, Empleado, Participacion } from "./dominio/tipos";
import { certificacionesPorVencer } from "./dominio/vigencias";

/*
 * Alertas de vigencia de certificaciones (decisiones 8 y 18 del sub-plan
 * 16b): por vencer en 30 días o menos es ATENCION y vencida es URGENTE. Llevan
 * a la pantalla de capacitación y las ve quien la ve.
 */

const REGLA_CERTIFICACION = "personal.certificacion-por-vencer";

/** Cuándo vence o venció, en días desde hoy (negativos si ya venció). */
function detalleDeVencimiento(vence: FechaISO, dias: number): string {
  if (dias < 0) {
    return `Venció el ${formatFecha(vence)}, hace ${formatCantidad(-dias, "día", "días")}.`;
  }
  if (dias === 0) return `Vence hoy, ${formatFecha(vence)}.`;
  return `Vence el ${formatFecha(vence)}, en ${formatCantidad(dias, "día", "días")}.`;
}

/** Las alertas de las certificaciones por vencer y vencidas, desde los datos ya leídos. */
export function alertasDeVigencia(
  empleados: readonly Empleado[],
  cursos: readonly Curso[],
  participaciones: readonly Participacion[],
  hoy: FechaISO,
): Alerta[] {
  return certificacionesPorVencer(empleados, cursos, participaciones, hoy).map(
    ({ empleado, curso, participacion, vence, estado, dias }): Alerta => ({
      id: `${REGLA_CERTIFICACION}:${participacion.id}`,
      regla: REGLA_CERTIFICACION,
      etiquetaRegla: "Certificaciones por vencer",
      modulo: "personal",
      severidad: estado === "VENCIDA" ? "URGENTE" : "ATENCION",
      titulo: `${curso.nombre} de ${empleado.nombre}`,
      detalle: detalleDeVencimiento(vence, dias),
      fecha: vence,
      ruta: "/personal/capacitacion",
      permiso: "personal.capacitacion.ver",
      sucursalId: empleado.sucursalId,
    }),
  );
}

/** Las alertas de todas las sucursales; es lo que carga el manifiesto. */
export async function alertasDePersonal(): Promise<Alerta[]> {
  const { repoCursos, repoEmpleados, repoParticipaciones } =
    await import("./datos/repositorios");
  const [empleados, cursos, participaciones] = await Promise.all([
    repoEmpleados.listarTodas(),
    repoCursos.listarTodas(),
    repoParticipaciones.listarTodas(),
  ]);
  return alertasDeVigencia(empleados, cursos, participaciones, contextoDatos().hoy);
}
