import { sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoRenta } from "../../dominio/tipos";
import type { CotizacionRenta } from "../../comercializacion/dominio/tipos";
import type { Campana, OrigenDeProspecto } from "./tipos";

/*
 * Campañas y origen de prospectos (decisión 15 del sub-plan 12). Un prospecto
 * es una cotización a un `ProspectoRenta`; ganado, la que ya generó contrato;
 * contrato, el vigente o en firma que nació de ella. La lógica es la de finco.
 */

export const ORIGENES_DE_PROSPECTO: readonly OrigenDeProspecto[] = [
  "REFERIDO",
  "SITIO_WEB",
  "LLAMADA",
  "REDES",
  "BROKER",
  "EVENTO",
];

export const ETIQUETA_ORIGEN_DE_PROSPECTO: Readonly<Record<OrigenDeProspecto, string>> = {
  REFERIDO: "Referido",
  SITIO_WEB: "Sitio web",
  LLAMADA: "Llamada",
  REDES: "Redes sociales",
  BROKER: "Broker",
  EVENTO: "Evento",
};

/** Indicadores de una campaña; los cocientes son `null` con divisor cero. */
export interface IndicadoresDeCampana {
  campanaId: string;
  prospectos: number;
  ganados: number;
  contratos: number;
  /** Contratos entre prospectos, como fracción. */
  conversion: number | null;
  /** Suma de la renta mensual de sus contratos. */
  rentaCerrada: number;
  inversion: number;
  costoPorProspecto: number | null;
  costoPorContrato: number | null;
}

/** Estados en que un contrato cuenta para su campaña. */
const CONTRATO_QUE_CUENTA: ReadonlySet<ContratoRenta["estado"]> = new Set([
  "VIGENTE",
  "EN_FIRMA",
]);

/** Si la campaña corre en `fecha`: ya empezó y, si tiene fin, no ha terminado. */
export function campanaVigente(
  campana: Pick<Campana, "inicio" | "fin">,
  fecha: FechaISO,
): boolean {
  return campana.inicio <= fecha && (campana.fin === undefined || fecha <= campana.fin);
}

/** La campaña de una cotización: solo la de un prospecto la tiene. */
export function campanaDeCotizacion(
  cotizacion: Pick<CotizacionRenta, "destinatario">,
): string | undefined {
  return cotizacion.destinatario.tipo === "PROSPECTO"
    ? cotizacion.destinatario.prospecto.campanaId
    : undefined;
}

function cociente(numerador: number, divisor: number): number | null {
  return divisor === 0 ? null : numerador / divisor;
}

/** Indicadores por campaña, en el orden de `campanas`. */
export function indicadoresDeCampanas(
  campanas: readonly Campana[],
  cotizaciones: readonly CotizacionRenta[],
  contratos: readonly ContratoRenta[],
): IndicadoresDeCampana[] {
  return campanas.map((campana) => {
    const suyas = cotizaciones.filter(
      (cotizacion) => campanaDeCotizacion(cotizacion) === campana.id,
    );
    const ids = new Set(suyas.map((cotizacion) => cotizacion.id));
    const cerrados = contratos.filter(
      (contrato) =>
        contrato.cotizacionId !== undefined &&
        ids.has(contrato.cotizacionId) &&
        CONTRATO_QUE_CUENTA.has(contrato.estado),
    );
    return {
      campanaId: campana.id,
      prospectos: suyas.length,
      ganados: suyas.filter((cotizacion) => cotizacion.estado === "CONTRATO_GENERADO")
        .length,
      contratos: cerrados.length,
      conversion: cociente(cerrados.length, suyas.length),
      rentaCerrada: sumar(cerrados.map((contrato) => contrato.rentaMensual)),
      inversion: campana.inversion,
      costoPorProspecto: cociente(campana.inversion, suyas.length),
      costoPorContrato: cociente(campana.inversion, cerrados.length),
    };
  });
}
