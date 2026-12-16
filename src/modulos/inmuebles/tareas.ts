import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { ejecutarActualizacion } from "./datos/servicios";

/**
 * Actualización anual de precios (decisión 5): el programador la corre una vez
 * por día y por sucursal activa, con el contexto fijado a esa sucursal. Solo
 * corre con la solución Precios y reglas prendida.
 */
export const tareaActualizacionDePrecios: TareaProgramada = {
  clave: "inmuebles.actualizacion-de-precios",
  etiqueta: "Actualización anual de precios de locales",
  modulo: "inmuebles",
  solucion: "precios-y-reglas",
  async ejecutar(hoy) {
    const { aplicados, pendientes } = await ejecutarActualizacion(hoy);
    return `${aplicados} ${aplicados === 1 ? "precio aplicado" : "precios aplicados"}, ${pendientes} por aprobar`;
  },
};

/** Las tareas de inmuebles; es lo que carga el manifiesto. */
export async function tareasDeInmuebles(): Promise<TareaProgramada[]> {
  return [tareaActualizacionDePrecios];
}
