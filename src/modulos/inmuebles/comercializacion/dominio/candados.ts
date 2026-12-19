import type { TipoPersona } from "@/modulos/catalogos";
import type { ContratoRenta, Local } from "@/modulos/inmuebles";
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { formatFecha, formatMoneda, formatMomento } from "@/nucleo/formato";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { TIPO_EXCEPCION } from "./excepcion";
import {
  ETIQUETA_DOCUMENTO,
  apartadoVigente,
  contratoDelLocalEn,
  documentosFaltantes,
  vigenciaVencida,
} from "./cotizacion";
import type { Candado, CotizacionRenta, IdCandado } from "./tipos";

/** Desde este plazo se exige aval o fianza (regla propia: finco lo pedía siempre). */
export const MESES_CON_AVAL = 24;

export const NOMBRE_CANDADO: Record<IdCandado, string> = {
  COTIZACION_OFICIAL: "Cotización oficial vigente",
  PRECIO_MINIMO: "Renta igual o mayor al mínimo",
  DISPONIBILIDAD: "Local disponible",
  EXPEDIENTE: "Expediente completo",
  AVAL: "Aval o fianza",
};

function candado(id: IdCandado, estado: Candado["estado"], detalle: string): Candado {
  return { id, nombre: NOMBRE_CANDADO[id], estado, detalle };
}

/**
 * Alguna excepción de precio de ese origen, autorizada, cuyo importe no pasa de
 * la renta: la cubre. Revisa todas, no solo la más reciente, así una solicitud
 * nueva pendiente no le quita la cobertura a una ya autorizada.
 */
export function excepcionQueCubre(
  autorizaciones: readonly Autorizacion[],
  origenId: string,
  renta: number,
): Autorizacion | undefined {
  return autorizaciones
    .filter(
      (a) =>
        a.tipo === TIPO_EXCEPCION &&
        a.origen.id === origenId &&
        a.estado === "AUTORIZADA" &&
        a.importe !== undefined &&
        a.importe <= renta,
    )
    .at(-1);
}

/**
 * Candado de precio: cumple con la renta igual o mayor al mínimo; con la renta
 * debajo, una excepción autorizada del origen lo deja en `EXCEPCION`; si no, falla.
 */
export function candadoPrecio(
  renta: number,
  minimo: number,
  autorizaciones: readonly Autorizacion[],
  origenId: string,
): Candado {
  if (renta >= minimo) {
    return candado(
      "PRECIO_MINIMO",
      "CUMPLE",
      `La renta de ${formatMoneda(renta)} cumple el mínimo de ${formatMoneda(minimo)}.`,
    );
  }
  const excepcion = excepcionQueCubre(autorizaciones, origenId, renta);
  if (excepcion) {
    return candado(
      "PRECIO_MINIMO",
      "EXCEPCION",
      `La renta está ${formatMoneda(minimo - renta)} bajo el mínimo, cubierta por la excepción ${excepcion.folio}.`,
    );
  }
  return candado(
    "PRECIO_MINIMO",
    "FALLA",
    `La renta de ${formatMoneda(renta)} está ${formatMoneda(minimo - renta)} bajo el mínimo de ${formatMoneda(minimo)}: pide una excepción.`,
  );
}

function candadoOficial(cotizacion: CotizacionRenta, hoy: FechaISO): Candado {
  if (cotizacion.estado === "BORRADOR") {
    return candado("COTIZACION_OFICIAL", "FALLA", "La cotización aún no se envía.");
  }
  if (cotizacion.estado !== "ENVIADA") {
    return candado("COTIZACION_OFICIAL", "FALLA", "La cotización ya no está abierta.");
  }
  return vigenciaVencida(cotizacion, hoy)
    ? candado(
        "COTIZACION_OFICIAL",
        "FALLA",
        `Venció el ${formatFecha(cotizacion.vigenteHasta)}: vuelve a enviarla.`,
      )
    : candado(
        "COTIZACION_OFICIAL",
        "CUMPLE",
        `Enviada y vigente hasta el ${formatFecha(cotizacion.vigenteHasta)}.`,
      );
}

function candadoDisponibilidad(
  cotizacion: CotizacionRenta,
  local: Local,
  contratosDelLocal: readonly ContratoRenta[],
  ahora: MomentoISO,
): Candado {
  const otro = contratoDelLocalEn(
    local.id,
    contratosDelLocal.filter((c) => c.cotizacionId !== cotizacion.id),
    ["EN_FIRMA", "VIGENTE"],
  );
  if (otro) {
    return candado(
      "DISPONIBILIDAD",
      "FALLA",
      `El local tiene el contrato ${otro.folio} ${otro.estado === "EN_FIRMA" ? "en firma" : "vigente"}.`,
    );
  }
  if (local.estatus === "DISPONIBLE") {
    return candado(
      "DISPONIBILIDAD",
      "CUMPLE",
      `El local ${local.codigo} está disponible.`,
    );
  }
  if (local.estatus === "EN_COTIZACION" && cotizacion.apartadoHasta !== undefined) {
    return apartadoVigente(cotizacion, ahora)
      ? candado(
          "DISPONIBILIDAD",
          "CUMPLE",
          `Apartado para esta cotización hasta el ${formatMomento(cotizacion.apartadoHasta)}.`,
        )
      : candado(
          "DISPONIBILIDAD",
          "FALLA",
          "El apartado de 72 horas venció: vuelve a enviar la cotización.",
        );
  }
  return candado(
    "DISPONIBILIDAD",
    "FALLA",
    local.estatus === "EN_COTIZACION"
      ? "El local está apartado por otra cotización."
      : `El local ${local.codigo} no está disponible.`,
  );
}

function candadoExpediente(
  cotizacion: CotizacionRenta,
  tipoPersona: TipoPersona,
): Candado {
  const faltan = documentosFaltantes(tipoPersona, cotizacion.expediente);
  return faltan.length === 0
    ? candado(
        "EXPEDIENTE",
        "CUMPLE",
        "Entregó todos los documentos de su tipo de persona.",
      )
    : candado(
        "EXPEDIENTE",
        "FALLA",
        `Falta: ${faltan.map((t) => ETIQUETA_DOCUMENTO[t].toLowerCase()).join(", ")}.`,
      );
}

/** El aval se exige desde 24 meses de plazo. */
export function exigeAval(plazoMeses: number): boolean {
  return plazoMeses >= MESES_CON_AVAL;
}

function candadoAval(cotizacion: CotizacionRenta): Candado {
  if (!exigeAval(cotizacion.plazoMeses)) {
    return candado(
      "AVAL",
      "CUMPLE",
      `Con menos de ${MESES_CON_AVAL} meses de plazo no se exige aval.`,
    );
  }
  return cotizacion.aval
    ? candado("AVAL", "CUMPLE", `Aval o fianza: ${cotizacion.aval}.`)
    : candado(
        "AVAL",
        "FALLA",
        `Un plazo de ${cotizacion.plazoMeses} meses exige aval o fianza.`,
      );
}

/** Los cinco candados de una cotización (decisión 6): se calculan, no se guardan. */
export function evaluarCandados(entrada: {
  cotizacion: CotizacionRenta;
  local: Local;
  /** Los contratos del local. */
  contratosDelLocal: readonly ContratoRenta[];
  autorizaciones: readonly Autorizacion[];
  tipoPersona: TipoPersona;
  hoy: FechaISO;
  ahora: MomentoISO;
}): Candado[] {
  const { cotizacion, local } = entrada;
  return [
    candadoOficial(cotizacion, entrada.hoy),
    candadoPrecio(
      cotizacion.rentaMensual,
      local.precioMinimo,
      entrada.autorizaciones,
      cotizacion.id,
    ),
    candadoDisponibilidad(cotizacion, local, entrada.contratosDelLocal, entrada.ahora),
    candadoExpediente(cotizacion, entrada.tipoPersona),
    candadoAval(cotizacion),
  ];
}

/**
 * Una renovación solo pasa el candado de precio contra el mínimo vigente del
 * local; la excepción que la cubre es la que tiene al contrato como origen
 * (decisión 12).
 */
export function evaluarCandadosRenovacion(
  renovacion: Pick<ContratoRenta, "id" | "rentaMensual">,
  local: Pick<Local, "precioMinimo">,
  autorizaciones: readonly Autorizacion[],
): Candado[] {
  return [
    candadoPrecio(
      renovacion.rentaMensual,
      local.precioMinimo,
      autorizaciones,
      renovacion.id,
    ),
  ];
}

/** «Generar contrato» se habilita solo si ningún candado falla. */
export function contratoDesbloqueado(candados: readonly Candado[]): boolean {
  return candados.every((c) => c.estado !== "FALLA");
}
