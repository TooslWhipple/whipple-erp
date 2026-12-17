import { contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio, type Moneda } from "@/nucleo/tipos";

import { validarLinea } from "../dominio/costos";
import type { ConceptoDeCosto, LineaDeCosto } from "../dominio/tipos";
import { repoCostos, repoEmbarques } from "./repositorios";

/*
 * Captura de costos logísticos (decisión 9 del sub-plan 15): una sola línea
 * por embarque y concepto. No consulta permisos: los aplica la pantalla.
 */

export interface EntradaLineaDeCosto {
  embarqueId: string;
  concepto: ConceptoDeCosto;
  moneda: Moneda;
  tipoCambio: number;
  presupuesto: number;
  /** Sin valor hasta que el concepto se factura. */
  real?: number;
}

/**
 * Crea o actualiza la línea del embarque y concepto. La fecha del real es la
 * de hoy cuando se captura o cambia, y se conserva si el real no cambió.
 */
export async function guardarLineaDeCosto(
  entrada: EntradaLineaDeCosto,
): Promise<LineaDeCosto> {
  const embarque = await repoEmbarques.obtener(entrada.embarqueId);
  if (!embarque) {
    throw new ErrorDeNegocio(
      "No se encontró el embarque. Puede que sea de otra sucursal.",
    );
  }
  const error = validarLinea(entrada);
  if (error) {
    throw new ErrorDeNegocio(error.motivo);
  }
  const existente = (await repoCostos.listarTodas()).find(
    (l) => l.embarqueId === embarque.id && l.concepto === entrada.concepto,
  );
  const fechaReal =
    entrada.real === undefined
      ? undefined
      : existente?.real === entrada.real && existente.fechaReal !== undefined
        ? existente.fechaReal
        : contextoDatos().hoy;
  const datos = {
    moneda: entrada.moneda,
    tipoCambio: entrada.tipoCambio,
    presupuesto: entrada.presupuesto,
    real: entrada.real,
    fechaReal,
  };
  return existente
    ? repoCostos.actualizar(existente.id, datos)
    : repoCostos.crear({
        ...datos,
        sucursalId: embarque.sucursalId,
        embarqueId: embarque.id,
        concepto: entrada.concepto,
      });
}
