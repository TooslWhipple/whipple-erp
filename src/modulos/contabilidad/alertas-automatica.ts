import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { totalesDePoliza } from "./dominio/polizas";
import { esSugerida } from "./dominio/sugeridas";
import type { Poliza } from "./dominio/tipos";

/*
 * Alerta de pólizas por confirmar (sub-plan 09 del catálogo 88): cada
 * borrador sugerido desde un CFDI avisa; a los 5 días sube a urgente.
 */

const REGLA = "contabilidad.poliza-por-confirmar";

/** Días desde que se sugirió a partir de los que la alerta es urgente. */
export const DIAS_URGENCIA_POR_CONFIRMAR = 5;

export function alertasAutomatica(polizas: readonly Poliza[], hoy: FechaISO): Alerta[] {
  return polizas.filter(esSugerida).map((poliza): Alerta => {
    const sugerida = poliza.creadoEn.slice(0, 10);
    const dias = Math.max(0, diasEntre(sugerida, hoy));
    return {
      id: `${REGLA}:${poliza.id}`,
      regla: REGLA,
      etiquetaRegla: "Pólizas por confirmar",
      modulo: "contabilidad",
      severidad: dias >= DIAS_URGENCIA_POR_CONFIRMAR ? "URGENTE" : "ATENCION",
      titulo: `Póliza ${poliza.folio} por confirmar`,
      detalle: `${poliza.concepto} por ${formatMoneda(totalesDePoliza(poliza).cargos)}. ${
        dias === 0
          ? "Sugerida hoy"
          : `Sugerida hace ${dias} ${dias === 1 ? "día" : "días"}`
      } desde un CFDI.`,
      fecha: sugerida,
      ruta: `/contabilidad/polizas-por-confirmar?id=${poliza.id}`,
      permiso: "contabilidad.por-confirmar.ver",
      sucursalId: poliza.sucursalId,
    };
  });
}

/** Las alertas de la sucursal activa; es lo que carga el aporte. */
export async function alertasDeContabilidadAutomatica(): Promise<Alerta[]> {
  const { repoPolizas } = await import("./datos/repositorios");
  return alertasAutomatica(await repoPolizas.listar(), contextoDatos().hoy);
}
