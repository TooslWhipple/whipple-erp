import type { TareaProgramada } from "@/nucleo/programador/tipos";

import { escanearLicitaciones } from "./datos/servicios-licitaciones-de-venta";
import { textoDeEscaneo } from "./dominio/escaneo";

/**
 * Escaneo diario de licitaciones (sub-plan 13b del catálogo 88, decisión 3):
 * el programador lo corre una vez por día al abrir la aplicación (el texto
 * dice «6:00, simulado») y una vez por sucursal; como el escaneo es
 * idempotente por fecha, la segunda sucursal solo lee el de hoy.
 */
export const tareaEscaneoDeLicitaciones: TareaProgramada = {
  clave: "obra.escaneo-de-licitaciones",
  etiqueta: "Escaneo diario de licitaciones (6:00, simulado)",
  modulo: "obra",
  solucion: "licitaciones-y-contratos",
  async ejecutar(hoy) {
    const { escaneo, yaEscaneado } = await escanearLicitaciones(hoy);
    return textoDeEscaneo(escaneo.nuevas, yaEscaneado);
  },
};

/** Las tareas de licitaciones y contratos; es lo que carga el aporte. */
export async function tareasDeVenta(): Promise<TareaProgramada[]> {
  return [tareaEscaneoDeLicitaciones];
}
