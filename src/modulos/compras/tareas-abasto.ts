import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { completarSeguimientos } from "./datos/servicios-pedidos";

/**
 * Rastreo de pedidos (decisión 7 del sub-plan 10b): el programador la corre
 * una vez por día y por sucursal activa, con el contexto fijado a esa
 * sucursal. Solo crea los seguimientos por omisión que falten; la lectura del
 * día la hace «Buscar actualizaciones».
 */
const tareaRastreoDePedidos: TareaProgramada = {
  clave: "compras.rastreo-de-pedidos",
  etiqueta: "Rastreo de pedidos: completar seguimientos",
  modulo: "compras",
  solucion: "pedidos-y-backorder",
  async ejecutar() {
    const creados = await completarSeguimientos();
    return `${creados} ${creados === 1 ? "seguimiento creado" : "seguimientos creados"}`;
  },
};

/** Las tareas del abasto en compras; es lo que carga el aporte. */
export async function tareasDeAbasto(): Promise<TareaProgramada[]> {
  return [tareaRastreoDePedidos];
}
