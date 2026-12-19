import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { ejecutarContabilidadAutomatica } from "./datos/servicios-automaticas";
import { textoDeContabilidadAutomatica } from "./dominio/sugeridas";

/**
 * Pólizas automáticas (decisión 23 del sub-plan 09 del catálogo 88): el
 * programador la corre una vez por día y por sucursal, con el usuario
 * `sistema`. Primero sugiere los CFDI como borradores y después genera las
 * pólizas del mes en curso. Solo corre con la contabilidad automática prendida.
 */
export const tareaPolizasAutomaticas: TareaProgramada = {
  clave: "contabilidad.polizas-automaticas",
  etiqueta: "Pólizas automáticas: CFDI por confirmar y operaciones del mes",
  modulo: "contabilidad",
  solucion: "contabilidad-automatica",
  async ejecutar() {
    return textoDeContabilidadAutomatica(await ejecutarContabilidadAutomatica());
  },
};

/** Las tareas de la contabilidad automática; es lo que carga el aporte. */
export async function tareasDeContabilidadAutomatica(): Promise<TareaProgramada[]> {
  return [tareaPolizasAutomaticas];
}
