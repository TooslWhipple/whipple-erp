import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { liberarApartadosVencidos } from "./datos/servicios";

/**
 * Liberación de apartados vencidos (decisión 7): el programador la corre una
 * vez por día y por sucursal activa, con el usuario `sistema`. Solo corre con
 * la solución ERP de plazas prendida.
 */
export const tareaApartadosVencidos: TareaProgramada = {
  clave: "inmuebles.apartados-vencidos",
  etiqueta: "Liberación de apartados vencidos de locales",
  modulo: "inmuebles",
  solucion: "erp-de-plazas",
  async ejecutar() {
    const { cotizaciones, locales } = await liberarApartadosVencidos();
    return `${cotizaciones} ${cotizaciones === 1 ? "apartado vencido" : "apartados vencidos"}, ${locales} ${locales === 1 ? "local liberado" : "locales liberados"}`;
  },
};

/** Las tareas de comercialización; es lo que carga el aporte. */
export async function tareasDeComercializacion(): Promise<TareaProgramada[]> {
  return [tareaApartadosVencidos];
}
