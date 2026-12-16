import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { conciliarDepositos, textoDeResumenConciliacion } from "./datos/servicios-pagos";

/**
 * Conciliación automática (decisión 10 del sub-plan 07): el programador la
 * corre una vez por día y por sucursal activa, con el usuario `sistema`, y
 * aplica los depósitos recibidos. Solo corre con la solución de pagos STP
 * prendida; «Ejecutar ahora» está en Conciliación bancaria y en Tareas.
 */
export const tareaConciliacionAutomatica: TareaProgramada = {
  clave: "finanzas.conciliacion-automatica",
  etiqueta: "Conciliación automática de depósitos",
  modulo: "finanzas",
  solucion: "pagos-y-conciliacion",
  async ejecutar() {
    return textoDeResumenConciliacion(await conciliarDepositos());
  },
};

/** Las tareas de pagos y conciliación; es lo que carga el aporte. */
export async function tareasDePagos(): Promise<TareaProgramada[]> {
  return [tareaConciliacionAutomatica];
}
