import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatCantidad, formatFecha } from "@/nucleo/formato";

import {
  ETIQUETA_ACCION_LICITACION,
  type DecisionDeLicitacion,
  type EscaneoDeLicitaciones,
  type LicitacionDeVenta,
} from "../dominio/licitaciones-de-venta";
import {
  semillaDecisionesDeLicitacion,
  semillaEscaneosDeLicitaciones,
  semillaLicitacionesDeVenta,
} from "./semillas-venta";

/*
 * Licitaciones de venta del sub-plan 13b del catálogo 88. Las tres
 * colecciones son globales (sin sucursal): el escaneo revisa los portales una
 * vez por día para toda la empresa, y la tarea que corre una vez por sucursal
 * ya encuentra el escaneo de hoy en la segunda.
 */

export const repoLicitacionesDeVenta: Repositorio<LicitacionDeVenta> =
  crearRepositorio<LicitacionDeVenta>({
    coleccion: "obra.licitacionesDeVenta",
    etiqueta: "Licitaciones de venta",
    prefijoId: "lv",
    semilla: semillaLicitacionesDeVenta,
    describir: (licitacion) => `${licitacion.folio} ${licitacion.titulo}`,
  });

export const repoDecisionesDeLicitacion: Repositorio<DecisionDeLicitacion> =
  crearRepositorio<DecisionDeLicitacion>({
    coleccion: "obra.decisionesDeLicitacion",
    etiqueta: "Decisiones de licitación",
    prefijoId: "dlv",
    semilla: semillaDecisionesDeLicitacion,
    describir: (decision) =>
      `${ETIQUETA_ACCION_LICITACION[decision.accion]} la licitación ${decision.licitacionId}`,
  });

export const repoEscaneosDeLicitaciones: Repositorio<EscaneoDeLicitaciones> =
  crearRepositorio<EscaneoDeLicitaciones>({
    coleccion: "obra.escaneosDeLicitaciones",
    etiqueta: "Escaneos de licitaciones",
    prefijoId: "esl",
    semilla: semillaEscaneosDeLicitaciones,
    describir: (escaneo) =>
      `Escaneo del ${formatFecha(escaneo.fecha)}: ${formatCantidad(escaneo.nuevas, "licitación nueva", "licitaciones nuevas")}`,
  });
