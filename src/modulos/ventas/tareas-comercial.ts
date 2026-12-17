import { formatCantidad } from "@/nucleo/formato";
import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { caducarPuntos } from "./datos/servicios-puntos";

/**
 * Caducidad de puntos (sub-plan 13 del catálogo 88, decisión 16): escribe los
 * `CADUCAR` de los lotes de años anteriores con saldo. Corre una vez por día y
 * por sucursal; como lee todas las sucursales, la segunda corrida ya ve lo que
 * escribió la primera. El saldo no depende de ella, solo el historial.
 */
export const tareaCaducidadDePuntos: TareaProgramada = {
  clave: "ventas.caducidad-de-puntos",
  etiqueta: "Caducidad de puntos al 31 de diciembre",
  modulo: "ventas",
  solucion: "programa-de-puntos",
  async ejecutar() {
    const escritos = await caducarPuntos();
    return escritos === 0
      ? "Sin lotes vencidos con saldo."
      : `${formatCantidad(escritos, "lote caducado", "lotes caducados")}.`;
  },
};

/** Las tareas comerciales; es lo que carga el aporte. */
export async function tareasComerciales(): Promise<TareaProgramada[]> {
  return [tareaCaducidadDePuntos];
}
