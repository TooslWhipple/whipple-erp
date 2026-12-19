import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_MOVIMIENTO } from "../dominio/posicion";
import type {
  CompromisoDeCapital,
  Fondo,
  Inversionista,
  MovimientoDeCapital,
  ReporteDeFondo,
} from "../dominio/tipos";
import {
  semillaCompromisos,
  semillaFondos,
  semillaInversionistas,
  semillaMovimientosDeCapital,
  semillaReportesDeFondo,
} from "./semillas";

/*
 * Repositorios del portal de inversionistas (C9.10): todos de empresa. Los
 * prefijos no repiten ninguno del repo (`cmp` y `mca` ya están tomados).
 */

export const repoInversionistas: Repositorio<Inversionista> =
  crearRepositorio<Inversionista>({
    coleccion: "portales.inversionistas",
    etiqueta: "Inversionistas",
    prefijoId: "inv",
    semilla: semillaInversionistas,
    describir: (i) => i.nombre,
  });

export const repoFondos: Repositorio<Fondo> = crearRepositorio<Fondo>({
  coleccion: "portales.fondos",
  etiqueta: "Fondos",
  prefijoId: "fon",
  semilla: semillaFondos,
  describir: (f) => f.nombre,
});

export const repoCompromisos: Repositorio<CompromisoDeCapital> =
  crearRepositorio<CompromisoDeCapital>({
    coleccion: "portales.compromisos",
    etiqueta: "Compromisos de capital",
    prefijoId: "cpc",
    semilla: semillaCompromisos,
    describir: (c) =>
      `Compromiso de ${formatMoneda(c.montoComprometido)} del inversionista ${c.inversionistaId} en el fondo ${c.fondoId}`,
  });

export const repoMovimientosDeCapital: Repositorio<MovimientoDeCapital> =
  crearRepositorio<MovimientoDeCapital>({
    coleccion: "portales.movimientos-de-capital",
    etiqueta: "Movimientos de capital",
    prefijoId: "mvc",
    semilla: semillaMovimientosDeCapital,
    describir: (m) =>
      `${ETIQUETA_TIPO_DE_MOVIMIENTO[m.tipo]} de ${formatMoneda(m.monto)} del inversionista ${m.inversionistaId} en el fondo ${m.fondoId}`,
  });

export const repoReportesDeFondo: Repositorio<ReporteDeFondo> =
  crearRepositorio<ReporteDeFondo>({
    coleccion: "portales.reportes-de-fondo",
    etiqueta: "Reportes de fondo",
    prefijoId: "rfo",
    semilla: semillaReportesDeFondo,
    describir: (r) => `Reporte ${r.trimestre} del fondo ${r.fondoId}`,
  });
