import type { TareaProgramada } from "@/nucleo/programador/tipos";

import {
  ejecutarCobranza,
  textoDeResumenCobranza,
} from "./datos/servicios-cobranza-automatica";

/**
 * Cobranza automática (decisión 23 del sub-plan 09 del catálogo 88): el
 * programador la corre una vez por día y por sucursal, con el usuario
 * `sistema`. Solo corre con la solución de cobranza automática prendida;
 * «Ejecutar ahora» está en Cobranza automática y en Tareas programadas.
 */
export const tareaCobranzaAutomatica: TareaProgramada = {
  clave: "finanzas.cobranza-automatica",
  etiqueta: "Cobranza automática: recordatorios a clientes",
  modulo: "finanzas",
  solucion: "cobranza-automatica",
  async ejecutar() {
    return textoDeResumenCobranza(await ejecutarCobranza());
  },
};

/** Las tareas de cartera; es lo que carga el aporte. */
export async function tareasDeCartera(): Promise<TareaProgramada[]> {
  return [tareaCobranzaAutomatica];
}
