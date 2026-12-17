import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad } from "@/nucleo/formato";
import type { TareaProgramada } from "@/nucleo/programador/tipos";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { repoServiciosDeRecoleccion } from "./datos/repositorios";
import { asignarARutaDeReparto, reasignablesHasta, rutasDeLaFecha } from "./datos/rutas";

/**
 * Asignación diaria de los servicios a la ruta de reparto (decisión 10): el
 * programador la corre una vez por día y por sucursal, con el contexto fijado
 * a esa sucursal. Asigna cada servicio reasignable de hoy o anterior a la
 * primera ruta abierta de hoy, por folio. Un servicio que falla no detiene a
 * los demás: se cuenta y se sigue.
 */
async function asignarRecoleccionesDelDia(hoy: FechaISO): Promise<string> {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio("Selecciona una sucursal para operar.");
  }
  const porAsignar = await reasignablesHasta(
    await repoServiciosDeRecoleccion.listar(),
    hoy,
  );
  if (porAsignar.length === 0) return "sin servicios por asignar";
  const [ruta] = await rutasDeLaFecha(hoy, sucursalActivaId);
  if (!ruta) {
    return `sin ruta de hoy: ${formatCantidad(porAsignar.length, "servicio pendiente", "servicios pendientes")}`;
  }
  let asignados = 0;
  let rechazados = 0;
  for (const servicio of porAsignar) {
    try {
      await asignarARutaDeReparto(servicio.id, ruta.id, hoy);
      asignados += 1;
    } catch (error) {
      if (!(error instanceof ErrorDeNegocio)) throw error;
      rechazados += 1;
    }
  }
  const resumen = `${formatCantidad(asignados, "servicio asignado", "servicios asignados")} a ${ruta.folio}`;
  return rechazados === 0
    ? resumen
    : `${resumen}; ${formatCantidad(rechazados, "servicio no se pudo asignar", "servicios no se pudieron asignar")}`;
}

export const tareaAsignarRecoleccion: TareaProgramada = {
  clave: "logistica.asignar-recoleccion",
  etiqueta: "Asignar los servicios de recolección a la ruta de hoy",
  modulo: "logistica",
  solucion: "rutas-de-recoleccion",
  ejecutar: asignarRecoleccionesDelDia,
};

/** Las tareas de recolección; es lo que carga el aporte. */
export async function tareasDeRecoleccion(): Promise<TareaProgramada[]> {
  return [tareaAsignarRecoleccion];
}
