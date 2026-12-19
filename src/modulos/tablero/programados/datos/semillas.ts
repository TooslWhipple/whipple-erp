import type { FechaISO } from "@/nucleo/tipos";

import { TIPO_DIARIO_DE_DIRECCION, type ReporteProgramado } from "../dominio";

/*
 * Seis reportes programados de la demo (decisión 17 del sub-plan 17 del
 * catálogo 88; el de ocupación de plazas, del 21d), todos activos y para el
 * Director general; el de cartera también para Finanzas. Las fechas salen de `hoy`.
 */

const DIRECTOR = "usr-001";
const FINANZAS = "usr-003";

type ReporteNuevo = Omit<ReporteProgramado, "id" | "creadoEn" | "actualizadoEn">;

const DEFINICIONES: readonly ReporteNuevo[] = [
  {
    nombre: "Ventas por vendedor del mes",
    tipo: "ventas-por-vendedor",
    frecuencia: "DIARIA",
    hora: "08:00",
    destinatarioIds: [DIRECTOR],
    activo: true,
  },
  {
    nombre: "Cartera y vencimientos",
    tipo: "antiguedad-cobrar",
    frecuencia: "SEMANAL",
    diaDeSemana: 1,
    hora: "09:00",
    destinatarioIds: [DIRECTOR, FINANZAS],
    activo: true,
  },
  {
    nombre: "Existencias valorizadas",
    tipo: "existencias-valorizadas",
    frecuencia: "DIARIA",
    hora: "07:30",
    destinatarioIds: [DIRECTOR],
    activo: true,
  },
  {
    nombre: "Cierre del mes: flujo de efectivo",
    tipo: "flujo-mensual",
    frecuencia: "MENSUAL",
    diaDelMes: 1,
    hora: "08:00",
    destinatarioIds: [DIRECTOR],
    activo: true,
  },
  {
    nombre: "Reporte diario de dirección",
    tipo: TIPO_DIARIO_DE_DIRECCION,
    frecuencia: "DIARIA",
    hora: "08:00",
    destinatarioIds: [DIRECTOR],
    activo: true,
  },
  {
    nombre: "Ocupación semanal de plazas",
    tipo: "ocupacion-semanal-plazas",
    frecuencia: "SEMANAL",
    diaDeSemana: 1,
    hora: "08:30",
    destinatarioIds: [DIRECTOR],
    activo: true,
  },
];

export function semillaReportesProgramados(hoy: FechaISO): ReporteProgramado[] {
  const momento = `${hoy}T00:00:00-06:00`;
  return DEFINICIONES.map((definicion, i) => ({
    ...definicion,
    id: `rpg-${String(i + 1).padStart(4, "0")}`,
    creadoEn: momento,
    actualizadoEn: momento,
  }));
}
