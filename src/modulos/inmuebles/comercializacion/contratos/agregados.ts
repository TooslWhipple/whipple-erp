import type { Cliente } from "@/modulos/catalogos";
import { contratoVigenteDe, type ContratoRenta, type Local } from "@/modulos/inmuebles";
import type { FechaISO } from "@/nucleo/tipos";

import { TODAS, contratosPorLocal } from "../../dominio/ocupacion";
import type { Plaza } from "../../dominio/tipos";
import {
  ESTADOS_VISIBLES_CONTRATO,
  estadoVisibleContrato,
  type EstadoVisibleContrato,
} from "../dominio/contratos";

export interface FilaContrato {
  contrato: ContratoRenta;
  local: Local;
  plaza: Plaza;
  /** `undefined` si el cliente ya no está en el catálogo. */
  cliente: string | undefined;
  estado: EstadoVisibleContrato;
  /** Es el contrato vigente de su local: ya empezó y es el más reciente que rige. */
  rige: boolean;
}

/** Filas de la lista; un contrato cuyo local o plaza ya no existe no se muestra. */
export function filasContratos(
  contratos: readonly ContratoRenta[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
  clientes: readonly Pick<Cliente, "id" | "nombre">[],
  hoy: FechaISO,
): FilaContrato[] {
  const localDe = new Map(locales.map((l) => [l.id, l]));
  const plazaDe = new Map(plazas.map((p) => [p.id, p]));
  const porLocal = contratosPorLocal(contratos);
  return contratos.flatMap((contrato) => {
    const local = localDe.get(contrato.localId);
    const plaza = local ? plazaDe.get(local.plazaId) : undefined;
    if (!local || !plaza) return [];
    const delLocal = porLocal.get(contrato.localId) ?? [];
    return [
      {
        contrato,
        local,
        plaza,
        cliente: clientes.find((c) => c.id === contrato.clienteId)?.nombre,
        estado: estadoVisibleContrato(contrato, delLocal, hoy),
        rige: contratoVigenteDe(contrato.localId, delLocal, hoy)?.id === contrato.id,
      },
    ];
  });
}

export interface IndicadoresContratos {
  /** Contratos que rigen hoy su local. */
  vigentes: number;
  /** De los que rigen, los ya vencidos que nadie renovó: el local sigue con ese contrato. */
  vencidosSinRenovar: number;
  porVencer: number;
  enFirma: number;
  /** Renta mensual de los que rigen: un «por iniciar» o un renovado no cuentan. */
  rentaVigente: number;
}

export function indicadoresContratos(
  filas: readonly FilaContrato[],
): IndicadoresContratos {
  const rigen = filas.filter((f) => f.rige);
  return {
    vigentes: rigen.length,
    vencidosSinRenovar: rigen.filter((f) => f.estado === "VENCIDO").length,
    porVencer: filas.filter((f) => f.estado === "POR_VENCER").length,
    enFirma: filas.filter((f) => f.estado === "EN_FIRMA").length,
    rentaVigente: rigen.reduce((s, f) => s + f.contrato.rentaMensual, 0),
  };
}

/** Cuántas filas hay en cada estado visible; es lo que cuentan las pestañas de la lista. */
export function conteosPorEstado(
  filas: readonly FilaContrato[],
): Record<EstadoVisibleContrato, number> {
  const conteos = Object.fromEntries(
    ESTADOS_VISIBLES_CONTRATO.map((estado) => [estado, 0]),
  ) as Record<EstadoVisibleContrato, number>;
  for (const fila of filas) conteos[fila.estado] += 1;
  return conteos;
}

export interface FiltroContratos {
  estado: EstadoVisibleContrato | typeof TODAS;
  plazaId: string;
}

export const FILTRO_INICIAL: FiltroContratos = { estado: TODAS, plazaId: TODAS };

export function hayFiltros(filtro: FiltroContratos): boolean {
  return filtro.estado !== TODAS || filtro.plazaId !== TODAS;
}

export function filtrarContratos(
  filas: readonly FilaContrato[],
  filtro: FiltroContratos,
): FilaContrato[] {
  return filas.filter(
    (f) =>
      (filtro.estado === TODAS || f.estado === filtro.estado) &&
      (filtro.plazaId === TODAS || f.plaza.id === filtro.plazaId),
  );
}
