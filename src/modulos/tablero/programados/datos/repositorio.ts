import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import { etiquetaDeFrecuencia, type ReporteProgramado } from "../dominio";
import { semillaReportesProgramados } from "./semillas";

/** Definiciones de la empresa, no de una sucursal: cada corrida arma el resumen de la suya. */
export const repoReportesProgramados: Repositorio<ReporteProgramado> =
  crearRepositorio<ReporteProgramado>({
    coleccion: "tablero.reportes-programados",
    etiqueta: "Reportes programados",
    prefijoId: "rpg",
    semilla: semillaReportesProgramados,
    describir: (reporte) => `${reporte.nombre} · ${etiquetaDeFrecuencia(reporte)}`,
  });
