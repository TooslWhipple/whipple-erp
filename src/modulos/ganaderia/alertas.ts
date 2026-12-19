import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad, formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { cumplimientoDeFases } from "./dominio/alimentacion";
import { ETIQUETA_FASE } from "./dominio/parametros";
import type { CicloDeEngorda, Corral } from "./dominio/tipos";

/*
 * Alerta de cambio de fórmula atrasado (decisión 8 del sub-plan 19, para el
 * tablero operativo): solo por cambios pendientes ya vencidos; de 1 a 3 días
 * es ATENCION y más, URGENTE. Un cambio hecho tarde se ve en la tabla de
 * alimentación pero no alerta: no queda nada por hacer.
 */

const REGLA_FASE_ATRASADA = "ganaderia.fase-atrasada";

/** Días vencidos hasta los que la alerta es de atención; más, urgente. */
const DIAS_DE_ATENCION = 3;

/** Las alertas de los cambios de fase pendientes y vencidos, desde los datos ya leídos. */
export function alertasDeFases(
  ciclos: readonly CicloDeEngorda[],
  corrales: readonly Corral[],
  hoy: FechaISO,
): Alerta[] {
  return ciclos
    .filter((ciclo) => ciclo.estado === "ABIERTO")
    .flatMap((ciclo) => {
      const corral = corrales.find((c) => c.id === ciclo.corralId);
      const responsable = corral?.responsableDeTurno ?? "";
      const clave = corral?.clave ?? ciclo.folio;
      return cumplimientoDeFases(ciclo, responsable, hoy)
        .filter((cambio) => !cambio.hecho)
        .map((cambio): Alerta => ({
          id: `${REGLA_FASE_ATRASADA}:${ciclo.id}:${cambio.fase}`,
          regla: REGLA_FASE_ATRASADA,
          etiquetaRegla: "Cambios de fórmula atrasados",
          modulo: "ganaderia",
          severidad: cambio.retraso > DIAS_DE_ATENCION ? "URGENTE" : "ATENCION",
          titulo: `Corral ${clave}: cambio a ${ETIQUETA_FASE[cambio.fase].toLowerCase()} pendiente`,
          detalle: `Tocaba el ${formatFecha(cambio.fechaDelPlan)}; va ${formatCantidad(cambio.retraso, "día vencido", "días vencidos")}. Responsable de turno: ${cambio.responsable}.`,
          fecha: cambio.fechaDelPlan,
          ruta: "/ganaderia/alimentacion",
          permiso: "ganaderia.alimentacion.ver",
          sucursalId: ciclo.sucursalId,
        }));
    });
}

/** Las alertas de todas las sucursales; es lo que carga el manifiesto. */
export async function alertasDeGanaderia(): Promise<Alerta[]> {
  const { repoCiclos, repoCorrales } = await import("./datos/repositorios");
  const [ciclos, corrales] = await Promise.all([
    repoCiclos.listarTodas(),
    repoCorrales.listarTodas(),
  ]);
  return alertasDeFases(ciclos, corrales, contextoDatos().hoy);
}
