import type { TonoChip } from "@/components/shared";
import { sumar } from "@/nucleo/dinero";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoConConsumo } from "../datos/servicios-contratos-marco";
import {
  ETIQUETA_ESTADO_CONTRATO_MARCO,
  diasParaVencer,
  nivelDeSaldo,
  type ContratoMarco,
  type EstadoDeContrato,
  type NivelDeSaldo,
} from "../dominio/contratos-marco";

/*
 * Lo que la pantalla de contratos marco deriva de sus datos (sub-plan 13b
 * del catálogo 88): tonos, textos, filtros y tarjetas.
 */

export const TONO_NIVEL_DE_SALDO: Record<NivelDeSaldo, TonoChip> = {
  HOLGADO: "verde",
  BAJO: "ambar",
  CRITICO: "rojo",
};

/** Tono de la barra de consumo según la fracción de saldo: los cortes son los de los avisos. */
export function tonoDeBarra(fraccionDeSaldo: number): TonoChip {
  return TONO_NIVEL_DE_SALDO[nivelDeSaldo(fraccionDeSaldo)];
}

/** «vence en 12 días», «vence hoy» o «venció hace 20 días». */
export function textoDeVigencia(
  contrato: Pick<ContratoMarco, "vigenciaFin">,
  hoy: FechaISO,
): string {
  const dias = diasParaVencer(contrato, hoy);
  if (dias === 0) return "vence hoy";
  return dias > 0
    ? `vence en ${formatCantidad(dias, "día", "días")}`
    : `venció hace ${formatCantidad(-dias, "día", "días")}`;
}

export type FiltroDeContratos = "TODOS" | EstadoDeContrato;

export const FILTROS_DE_CONTRATOS: readonly {
  id: FiltroDeContratos;
  etiqueta: string;
}[] = [
  { id: "TODOS", etiqueta: "Todos" },
  { id: "VIGENTE", etiqueta: "Vigentes" },
  { id: "POR_INICIAR", etiqueta: ETIQUETA_ESTADO_CONTRATO_MARCO.POR_INICIAR.etiqueta },
  { id: "AGOTADO", etiqueta: "Agotados" },
  { id: "VENCIDO", etiqueta: "Vencidos" },
];

export function conteoPorFiltro(
  filas: readonly Pick<ContratoConConsumo, "estado">[],
): Record<FiltroDeContratos, number> {
  const conteo: Record<FiltroDeContratos, number> = {
    TODOS: filas.length,
    VIGENTE: 0,
    POR_INICIAR: 0,
    AGOTADO: 0,
    VENCIDO: 0,
  };
  for (const fila of filas) conteo[fila.estado] += 1;
  return conteo;
}

/** Lo que muestran las tarjetas: vigentes, con cada aviso y el saldo que les queda. */
export function resumenDeContratos(
  filas: readonly Pick<ContratoConConsumo, "estado" | "avisos" | "consumo">[],
): { vigentes: number; porVencer: number; porAgotarse: number; saldoVigente: number } {
  const vigentes = filas.filter((f) => f.estado === "VIGENTE");
  return {
    vigentes: vigentes.length,
    porVencer: vigentes.filter((f) => f.avisos.includes("POR_VENCER")).length,
    porAgotarse: vigentes.filter((f) => f.avisos.includes("POR_AGOTARSE")).length,
    saldoVigente: sumar(vigentes.map((f) => f.consumo.saldo)),
  };
}
