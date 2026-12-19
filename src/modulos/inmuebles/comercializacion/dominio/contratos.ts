import type { TonoChip } from "@/components/shared";
import {
  aplicarRegla,
  contratoPorVencer,
  inpcDe,
  type ContratoRenta,
} from "@/modulos/inmuebles";
import { anioDe, diasEntre, sumarDias, sumarMeses } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { PLAZO_MAXIMO, PLAZO_MINIMO } from "./cotizacion";
import type { CotizacionRenta } from "./tipos";

/** Folio de los contratos de renta: `CTR-AAAA-NNNN`, la serie que ya usan los sembrados. */
export const PREFIJO_FOLIO_CONTRATO = "CTR";

/** Días de un mes promedio (365.25 / 12), para pasar la duración de un contrato a meses. */
const DIAS_POR_MES = 30.4375;

/** Un contrato listo para `crear`: sin id ni fechas de registro. */
export type ContratoNuevo = Omit<ContratoRenta, "id" | "creadoEn" | "actualizadoEn">;

/** Meses que dura un contrato entre su inicio y su fin, redondeados. */
export function mesesDeContrato(contrato: Pick<ContratoRenta, "inicio" | "fin">): number {
  return Math.round(diasEntre(contrato.inicio, contrato.fin) / DIAS_POR_MES);
}

/**
 * Contrato que nace de una cotización al generarlo (decisión 11): en firma,
 * con los términos y la regla pactada de la cotización y el cliente ya resuelto.
 */
export function contratoDesdeCotizacion(
  cotizacion: CotizacionRenta,
  clienteId: string,
  folio: string,
): ContratoNuevo {
  return {
    sucursalId: cotizacion.sucursalId,
    folio,
    localId: cotizacion.localId,
    clienteId,
    inicio: cotizacion.inicioContrato,
    fin: sumarMeses(cotizacion.inicioContrato, cotizacion.plazoMeses),
    rentaMensual: cotizacion.rentaMensual,
    estado: "EN_FIRMA",
    cotizacionId: cotizacion.id,
    depositoMeses: cotizacion.depositoMeses,
    mesesGracia: cotizacion.mesesGracia,
    reglaPactada: cotizacion.reglaPactada,
  };
}

/* -------------------------------------------------------------- Renovación */

/** La renovación de un contrato en alguno de los estados dados. */
export function renovacionDe(
  contrato: Pick<ContratoRenta, "id">,
  contratos: readonly ContratoRenta[],
  estados: readonly ContratoRenta["estado"][],
): ContratoRenta | undefined {
  return contratos.find(
    (c) => c.contratoAnteriorId === contrato.id && estados.includes(c.estado),
  );
}

/** Solo puede haber una renovación en borrador o en firma por contrato. */
export function renovacionAbierta(
  contrato: Pick<ContratoRenta, "id">,
  contratos: readonly ContratoRenta[],
): ContratoRenta | undefined {
  return renovacionDe(contrato, contratos, ["BORRADOR", "EN_FIRMA"]);
}

/** Lleva un plazo al rango permitido de 1 a 60 meses. */
export function plazoPermitido(meses: number): number {
  return Math.min(PLAZO_MAXIMO, Math.max(PLAZO_MINIMO, meses));
}

export interface PropuestaRenovacion {
  inicio: FechaISO;
  fin: FechaISO;
  plazoMeses: number;
  rentaMensual: number;
}

/**
 * Términos de la renovación (decisión 12): empieza al día siguiente del fin,
 * dura lo mismo (hasta 60 meses) y la renta sube con la regla pactada y el
 * INPC del año en que empieza.
 */
export function proponerRenovacion(
  contrato: Pick<ContratoRenta, "inicio" | "fin" | "rentaMensual" | "reglaPactada">,
): PropuestaRenovacion {
  const inicio = sumarDias(contrato.fin, 1);
  const plazoMeses = plazoPermitido(mesesDeContrato(contrato));
  return {
    inicio,
    fin: sumarMeses(inicio, plazoMeses),
    plazoMeses,
    rentaMensual: aplicarRegla(
      contrato.rentaMensual,
      contrato.reglaPactada,
      inpcDe(anioDe(inicio)),
    ),
  };
}

/** Borrador de renovación ligado al contrato anterior; la gracia no se repite. */
export function renovacionDesdeContrato(
  contrato: ContratoRenta,
  folio: string,
): ContratoNuevo {
  const propuesta = proponerRenovacion(contrato);
  return {
    sucursalId: contrato.sucursalId,
    folio,
    localId: contrato.localId,
    clienteId: contrato.clienteId,
    inicio: propuesta.inicio,
    fin: propuesta.fin,
    rentaMensual: propuesta.rentaMensual,
    estado: "BORRADOR",
    contratoAnteriorId: contrato.id,
    depositoMeses: contrato.depositoMeses,
    mesesGracia: 0,
    reglaPactada: contrato.reglaPactada,
  };
}

/* ---------------------------------------------------------- Estado visible */

/** Estado que ve el usuario: el del ciclo de vida o, si ya rige, su vigencia derivada. */
export type EstadoVisibleContrato =
  | "BORRADOR"
  | "EN_FIRMA"
  | "POR_INICIAR"
  | "VIGENTE"
  | "POR_VENCER"
  | "VENCIDO"
  | "RENOVADO"
  | "TERMINADO"
  | "CANCELADO";

export const ESTADOS_VISIBLES_CONTRATO: readonly EstadoVisibleContrato[] = [
  "BORRADOR",
  "EN_FIRMA",
  "POR_INICIAR",
  "VIGENTE",
  "POR_VENCER",
  "VENCIDO",
  "RENOVADO",
  "TERMINADO",
  "CANCELADO",
];

export const ETIQUETA_ESTADO_CONTRATO: Record<EstadoVisibleContrato, string> = {
  BORRADOR: "Borrador",
  EN_FIRMA: "En firma",
  POR_INICIAR: "Por iniciar",
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  RENOVADO: "Renovado",
  TERMINADO: "Terminado",
  CANCELADO: "Cancelado",
};

export const TONO_ESTADO_CONTRATO: Record<EstadoVisibleContrato, TonoChip> = {
  BORRADOR: "neutro",
  EN_FIRMA: "morado",
  POR_INICIAR: "azul",
  VIGENTE: "verde",
  POR_VENCER: "ambar",
  VENCIDO: "rojo",
  RENOVADO: "neutro",
  TERMINADO: "neutro",
  CANCELADO: "neutro",
};

/**
 * Estado visible de un contrato (decisión 12). Un vigente que aún no empieza
 * está «por iniciar»; uno ya terminado cuya renovación está vigente, «renovado»;
 * sin ella, «vencido». Por vencer lo decide `contratoPorVencer`: una renovación
 * en firma o vigente lo saca de ahí.
 */
export function estadoVisibleContrato(
  contrato: ContratoRenta,
  contratosDelLocal: readonly ContratoRenta[],
  hoy: FechaISO,
): EstadoVisibleContrato {
  if (contrato.estado !== "VIGENTE") return contrato.estado;
  if (contrato.inicio > hoy) return "POR_INICIAR";
  if (contrato.fin < hoy) {
    return renovacionDe(contrato, contratosDelLocal, ["VIGENTE"])
      ? "RENOVADO"
      : "VENCIDO";
  }
  return contratoPorVencer(contrato, contratosDelLocal, hoy) ? "POR_VENCER" : "VIGENTE";
}

/** Se puede renovar un contrato vigente que ya empezó y no tiene renovación abierta ni firmada. */
export function renovable(
  contrato: ContratoRenta,
  contratosDelLocal: readonly ContratoRenta[],
  hoy: FechaISO,
): boolean {
  const estado = estadoVisibleContrato(contrato, contratosDelLocal, hoy);
  return (
    (estado === "VIGENTE" || estado === "POR_VENCER" || estado === "VENCIDO") &&
    renovacionDe(contrato, contratosDelLocal, ["BORRADOR", "EN_FIRMA", "VIGENTE"]) ===
      undefined
  );
}
