import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { TOLERANCIA_ETA_MINUTOS, desfaseDeRuta, rutaEnRiesgo } from "./dominio/monitor";
import type { HoraDelDia, RutaDeReparto, UnidadDeReparto } from "./dominio/tipos";

/*
 * Alertas de logística (decisión 17): una por ruta de reparto en curso que va
 * en riesgo. Llevan al monitor y las ve quien tiene `logistica.monitor.ver`.
 */

const REGLA_UNIDAD_EN_RIESGO = "logistica.unidad-en-riesgo";

/** Rutas de reparto de hoy en curso y en riesgo; urgente si el desfase pasa del doble de la tolerancia. */
export function alertasUnidadEnRiesgo(
  rutas: readonly RutaDeReparto[],
  unidades: readonly UnidadDeReparto[],
  hoy: FechaISO,
  llegadasDe: (ruta: RutaDeReparto) => readonly HoraDelDia[],
): Alerta[] {
  const claveDe = new Map(unidades.map((u) => [u.id, u.clave]));
  return rutas
    .filter((ruta) => ruta.fecha === hoy && rutaEnRiesgo(ruta, llegadasDe(ruta)))
    .map((ruta): Alerta => {
      const desfase = desfaseDeRuta(ruta, llegadasDe(ruta));
      const unidad = (ruta.unidadId && claveDe.get(ruta.unidadId)) || ruta.nombre;
      return {
        id: `${REGLA_UNIDAD_EN_RIESGO}:${ruta.id}`,
        regla: REGLA_UNIDAD_EN_RIESGO,
        etiquetaRegla: "Unidades de reparto en riesgo",
        modulo: "logistica",
        severidad: desfase > 2 * TOLERANCIA_ETA_MINUTOS ? "URGENTE" : "ATENCION",
        titulo: `${unidad} va ${formatCantidad(desfase, "minuto", "minutos")} atrasada`,
        detalle: `${ruta.folio} · ${ruta.nombre}: la ETA de sus entregas pendientes se corre ${formatCantidad(desfase, "minuto", "minutos")}.`,
        fecha: ruta.fecha,
        ruta: "/logistica/monitor",
        permiso: "logistica.monitor.ver",
        sucursalId: ruta.sucursalId,
      };
    });
}

export async function alertasDeLogistica(): Promise<Alerta[]> {
  const [{ repoRutas, repoUnidadesDeReparto }, { llegadasPlaneadasDe }] =
    await Promise.all([import("./datos/repositorios"), import("./datos/ubicacion")]);
  const { hoy } = contextoDatos();
  const [rutas, unidades] = await Promise.all([
    repoRutas.listarTodas(),
    repoUnidadesDeReparto.listarTodas(),
  ]);
  return alertasUnidadEnRiesgo(rutas, unidades, hoy, llegadasPlaneadasDe);
}
