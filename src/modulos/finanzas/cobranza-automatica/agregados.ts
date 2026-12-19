import {
  ETAPAS_DE_GESTION,
  ETIQUETA_ETAPA_GESTION,
  describirRegla,
  type EnvioDeCobranza,
  type EtapaDeGestion,
  type ReglaDeCobranza,
  type TarjetaDeCartera,
} from "../dominio/cobranza";
import { ETIQUETA_RANGO_ANTIGUEDAD, RANGOS_ANTIGUEDAD } from "../dominio/cartera";
import type { CuentaPorCobrar } from "../dominio/tipos";

/*
 * Cobranza automática (capturas p09-2 y p22-3): el tablero por antigüedad o
 * por etapa, sus indicadores y el historial de envíos.
 */

export type VistaCobranza = "TABLERO" | "REGLAS" | "HISTORIAL";
export type AgrupacionTablero = "ANTIGUEDAD" | "ETAPA";

export interface ColumnaTablero {
  id: string;
  titulo: string;
  items: TarjetaDeCartera[];
}

/** Columnas corriente, 1-30, 31-60, 61-90 y +90. */
export function agruparPorRango(tarjetas: readonly TarjetaDeCartera[]): ColumnaTablero[] {
  return RANGOS_ANTIGUEDAD.map((rango) => ({
    id: rango,
    titulo: ETIQUETA_RANGO_ANTIGUEDAD[rango],
    items: tarjetas.filter((tarjeta) => tarjeta.rango === rango),
  }));
}

/** El kanban de p22-3: por vencer, vencida sin gestión, recordatorio, promesa y pagada. */
export function agruparPorEtapa(tarjetas: readonly TarjetaDeCartera[]): ColumnaTablero[] {
  return ETAPAS_DE_GESTION.map((etapa) => ({
    id: etapa,
    titulo: ETIQUETA_ETAPA_GESTION[etapa],
    items: tarjetas.filter((tarjeta) => tarjeta.etapa === etapa),
  }));
}

export function conteoPorEtapa(
  tarjetas: readonly TarjetaDeCartera[],
): Record<EtapaDeGestion, number> {
  const contar = (etapa: EtapaDeGestion) =>
    tarjetas.filter((tarjeta) => tarjeta.etapa === etapa).length;
  return {
    POR_VENCER: contar("POR_VENCER"),
    VENCIDA_SIN_GESTION: contar("VENCIDA_SIN_GESTION"),
    RECORDATORIO_ENVIADO: contar("RECORDATORIO_ENVIADO"),
    PROMESA_DE_PAGO: contar("PROMESA_DE_PAGO"),
    PAGADA: contar("PAGADA"),
  };
}

export type FiltroEnvio = "TODOS" | EnvioDeCobranza["estado"];

export interface FilaHistorial {
  envio: EnvioDeCobranza;
  cliente: string;
  folio: string;
  regla: string;
}

/** El historial con cliente, folio y la regla en palabras; el más reciente primero. */
export function filasDeHistorial(
  envios: readonly EnvioDeCobranza[],
  reglas: readonly ReglaDeCobranza[],
  cuentas: readonly CuentaPorCobrar[],
  nombres: ReadonlyMap<string, string>,
): FilaHistorial[] {
  const porRegla = new Map(reglas.map((regla) => [regla.id, regla]));
  const folios = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta.folio]));
  return envios
    .map((envio) => {
      const regla = porRegla.get(envio.reglaId);
      return {
        envio,
        cliente: nombres.get(envio.clienteId) ?? envio.clienteId,
        folio: folios.get(envio.cuentaId) ?? envio.cuentaId,
        regla: regla ? describirRegla(regla) : "Regla eliminada",
      };
    })
    .sort(
      (a, b) =>
        b.envio.fecha.localeCompare(a.envio.fecha) ||
        b.envio.creadoEn.localeCompare(a.envio.creadoEn),
    );
}

export function filtrarHistorial(
  filas: readonly FilaHistorial[],
  filtro: FiltroEnvio,
): FilaHistorial[] {
  return filtro === "TODOS"
    ? [...filas]
    : filas.filter((fila) => fila.envio.estado === filtro);
}
