import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { FechaISO } from "@/nucleo/tipos";

import { cargarEntradaDeFichas } from "./carga";
import { armarFichas, type FichaDeCliente } from "./dominio/ficha";
import { rutaDeCliente360 } from "./ruta";

const REGLA = "catalogos.cliente-en-riesgo";

/** Una alerta de atención por cliente en riesgo, con la ruta a su ficha. */
export function alertasClientesEnRiesgo(
  fichas: readonly FichaDeCliente[],
  hoy: FechaISO,
): Alerta[] {
  return fichas
    .filter((ficha) => ficha.situacion === "EN_RIESGO")
    .map((ficha) => ({
      id: `${REGLA}:${ficha.cliente.id}`,
      regla: REGLA,
      etiquetaRegla: "Clientes en riesgo",
      modulo: "catalogos",
      severidad: "ATENCION",
      titulo: `${ficha.cliente.nombre} está en riesgo`,
      detalle: `${ficha.motivos.join(". ")}.`,
      fecha: hoy,
      ruta: rutaDeCliente360(ficha.cliente.id),
      permiso: "catalogos.cliente-360.ver",
    }));
}

/**
 * Lo que carga el aporte. `reunirAlertas` filtra por módulo y `catalogos`
 * siempre está activo: por eso la regla consulta su propia solución y, con
 * `cliente-360` apagada, no carga nada. No se filtra por vendedor: el
 * catálogo de clientes es compartido.
 */
export async function alertasDeCliente360(): Promise<Alerta[]> {
  if (!(await solucionPrendida("cliente-360"))) {
    return [];
  }
  const { hoy } = contextoDatos();
  return alertasClientesEnRiesgo(armarFichas(await cargarEntradaDeFichas(), hoy), hoy);
}
