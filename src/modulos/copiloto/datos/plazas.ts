import { repoCuentasPorCobrar, type CuentaPorCobrar } from "@/modulos/finanzas";
import {
  repoContratos,
  repoLocales,
  repoOcupacionMensual,
  repoPlazas,
  type ContratoRenta,
  type Local,
  type OcupacionMensual,
  type Plaza,
} from "@/modulos/inmuebles";
import { repoReportesProgramados, type ReporteProgramado } from "@/modulos/tablero";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { FechaISO } from "@/nucleo/tipos";

/** Permiso para ver la cobranza de rentas: sin él, el copiloto no lee saldos de renta. */
export const PERMISO_DE_RENTAS = "inmuebles.rentas.ver";

/**
 * Lo que sabe el copiloto de plazas; una parte ausente es una solución apagada.
 * Las plazas siempre llegan: el copiloto cuelga de la operación de plazas.
 */
export interface ContextoDePlazas {
  hoy: FechaISO;
  plazas: readonly Plaza[];
  /** Plano de locales: el estatus de cada local. */
  locales?: readonly Local[];
  /** Operación de plazas: contratos de renta e histórico de ocupación. */
  contratos?: readonly ContratoRenta[];
  historico?: readonly OcupacionMensual[];
  /** Precios y reglas: el mínimo autorizado de cada local vale para comparar. */
  conPrecios: boolean;
  /**
   * Cobranza de rentas: las cuentas por cobrar de la sucursal. Ausentes si la
   * solución está apagada o el rol no tiene `PERMISO_DE_RENTAS`.
   */
  cuentas?: readonly CuentaPorCobrar[];
  /** Reportes programados. */
  programados?: readonly ReporteProgramado[];
}

/**
 * Reúne una vez lo que responde el copiloto de plazas, de la sucursal activa.
 * Las cuentas de renta solo se leen si `verRentas` (el rol tiene
 * `PERMISO_DE_RENTAS`). Solo lee: no escribe nada ni programa reportes
 * (decisión 53).
 */
export async function cargarContextoDePlazas(
  verRentas: boolean,
): Promise<ContextoDePlazas> {
  const { hoy } = contextoDatos();
  const [conLocales, conOperacion, conPrecios, conCobranza, conProgramados] =
    await Promise.all([
      solucionPrendida("plano-de-locales"),
      solucionPrendida("erp-de-plazas"),
      solucionPrendida("precios-y-reglas"),
      solucionPrendida("cobranza-de-rentas"),
      solucionPrendida("reportes-programados"),
    ]);
  const [plazas, locales, contratos, historico, cuentas, programados] = await Promise.all(
    [
      repoPlazas.listar(),
      conLocales ? repoLocales.listar() : Promise.resolve(undefined),
      conOperacion ? repoContratos.listar() : Promise.resolve(undefined),
      conOperacion ? repoOcupacionMensual.listar() : Promise.resolve(undefined),
      conCobranza && verRentas
        ? repoCuentasPorCobrar.listar()
        : Promise.resolve(undefined),
      conProgramados ? repoReportesProgramados.listar() : Promise.resolve(undefined),
    ],
  );
  return {
    hoy,
    plazas,
    ...(locales ? { locales } : {}),
    ...(contratos ? { contratos } : {}),
    ...(historico ? { historico } : {}),
    conPrecios,
    ...(cuentas ? { cuentas } : {}),
    ...(programados ? { programados } : {}),
  };
}
