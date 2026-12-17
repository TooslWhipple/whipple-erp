import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  errorDeReporte,
  type EntradaDeReporte,
  type ReporteProgramado,
} from "../dominio";
import { repoReportesProgramados } from "./repositorio";

/*
 * Alta, edición y activación de reportes programados (decisión 9 del sub-plan
 * 17 del catálogo 88). La validación es la de `errorDeReporte`; solo se
 * guarda el día que pide la frecuencia.
 */

function normalizar(entrada: EntradaDeReporte): EntradaDeReporte {
  const error = errorDeReporte(entrada);
  if (error) throw new ErrorDeNegocio(error.motivo);
  return {
    nombre: entrada.nombre.trim(),
    tipo: entrada.tipo,
    frecuencia: entrada.frecuencia,
    diaDeSemana: entrada.frecuencia === "SEMANAL" ? entrada.diaDeSemana : undefined,
    diaDelMes: entrada.frecuencia === "MENSUAL" ? entrada.diaDelMes : undefined,
    hora: entrada.hora,
    destinatarioIds: [...new Set(entrada.destinatarioIds)],
  };
}

/** Da de alta una definición activa. */
export async function crearReporteProgramado(
  entrada: EntradaDeReporte,
): Promise<ReporteProgramado> {
  return repoReportesProgramados.crear({ ...normalizar(entrada), activo: true });
}

/** Cambia la definición sin tocar si está activa. */
export async function editarReporteProgramado(
  id: string,
  entrada: EntradaDeReporte,
): Promise<ReporteProgramado> {
  return repoReportesProgramados.actualizar(id, normalizar(entrada));
}

/** La activa o la desactiva: desactivada, no genera tarea. */
export async function alternarReporteProgramado(id: string): Promise<ReporteProgramado> {
  const reporte = await repoReportesProgramados.obtener(id);
  if (!reporte) {
    throw new ErrorDeNegocio("No se encontró el reporte programado.");
  }
  return repoReportesProgramados.actualizar(id, { activo: !reporte.activo });
}
