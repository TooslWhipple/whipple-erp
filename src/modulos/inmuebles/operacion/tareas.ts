import { formatCantidad } from "@/nucleo/formato";
import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { emitirRentas } from "./datos/servicios-rentas";

/**
 * Emisión de rentas por aniversario y carga de recargos (decisión 2): el
 * programador la corre una vez por día y por sucursal activa, con el usuario
 * `sistema`, y solo con la solución Cobranza de rentas prendida.
 */
export const tareaEmisionDeRentas: TareaProgramada = {
  clave: "inmuebles.emision-de-rentas",
  etiqueta: "Emisión de rentas por aniversario y recargos",
  modulo: "inmuebles",
  solucion: "cobranza-de-rentas",
  async ejecutar() {
    const { rentas, recargos } = await emitirRentas();
    return `${formatCantidad(rentas, "renta emitida", "rentas emitidas")}, ${formatCantidad(recargos, "recargo cargado", "recargos cargados")}`;
  },
};

/** Las tareas de la operación de plazas; es lo que carga el aporte. */
export async function tareasDeOperacion(): Promise<TareaProgramada[]> {
  return [tareaEmisionDeRentas];
}
