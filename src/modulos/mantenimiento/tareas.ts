import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { generarPreventivos } from "./datos/servicios";

/**
 * Programa preventivo (decisión 9): el programador la corre una vez por día y
 * por sucursal activa, con el contexto fijado a esa sucursal y al usuario de
 * sistema. «Generar órdenes del mes» la lanza a mano con `ejecutarTarea`.
 */
export const tareaGenerarPreventivos: TareaProgramada = {
  clave: "mantenimiento.generar-preventivos",
  etiqueta: "Generar las órdenes preventivas del mes",
  modulo: "mantenimiento",
  solucion: "mantenimiento-de-equipo",
  async ejecutar(hoy) {
    const creadas = (await generarPreventivos(hoy)).length;
    return `${creadas} ${creadas === 1 ? "orden preventiva creada" : "órdenes preventivas creadas"}`;
  },
};

/** Las tareas de mantenimiento; es lo que carga el manifiesto. */
export async function tareasDeMantenimiento(): Promise<TareaProgramada[]> {
  return [tareaGenerarPreventivos];
}
