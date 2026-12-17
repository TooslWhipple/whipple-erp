import type { TonoChip } from "@/components/shared";
import { formatCantidad } from "@/nucleo/formato";

import type {
  DocumentoAduanal,
  ExpedienteAduanal,
  TipoDeDocumentoAduanal,
} from "./tipos";

/*
 * Expediente aduanal (decisión 8; diseño propio, por validar con Allan): un
 * checklist de siete documentos fijos hasta la liberación. El estado se
 * deriva del checklist y de `liberadoEn`.
 */

/** Los siete documentos del checklist, en orden. */
export const DOCUMENTOS_ADUANALES: readonly TipoDeDocumentoAduanal[] = [
  "FACTURA_COMERCIAL",
  "LISTA_DE_EMPAQUE",
  "CONOCIMIENTO_DE_EMBARQUE",
  "CERTIFICADO_DE_ORIGEN",
  "CLASIFICACION_ARANCELARIA",
  "PEDIMENTO",
  "PAGO_DE_CONTRIBUCIONES",
];

export const ETIQUETA_DOCUMENTO_ADUANAL: Record<TipoDeDocumentoAduanal, string> = {
  FACTURA_COMERCIAL: "Factura comercial",
  LISTA_DE_EMPAQUE: "Lista de empaque",
  CONOCIMIENTO_DE_EMBARQUE: "Conocimiento de embarque (BL)",
  CERTIFICADO_DE_ORIGEN: "Certificado de origen",
  CLASIFICACION_ARANCELARIA: "Clasificación arancelaria revisada",
  PEDIMENTO: "Pedimento",
  PAGO_DE_CONTRIBUCIONES: "Comprobante de pago de contribuciones",
};

/** La tarea que queda mientras falta cada documento (las de la captura `p15-1`). */
const TAREA_DE_DOCUMENTO: Record<TipoDeDocumentoAduanal, string> = {
  FACTURA_COMERCIAL: "Recibir la factura comercial",
  LISTA_DE_EMPAQUE: "Recibir la lista de empaque",
  CONOCIMIENTO_DE_EMBARQUE: "Recibir el BL original",
  CERTIFICADO_DE_ORIGEN: "Recibir el certificado de origen",
  CLASIFICACION_ARANCELARIA: "Revisar clasificación arancelaria",
  PEDIMENTO: "Subir pedimento",
  PAGO_DE_CONTRIBUCIONES: "Pagar contribuciones",
};

/** El checklist de un expediente nuevo: los siete documentos sin recibir. */
export function documentosEnBlanco(): DocumentoAduanal[] {
  return DOCUMENTOS_ADUANALES.map((tipo) => ({ tipo }));
}

export type EstadoDeExpediente = "EN_INTEGRACION" | "LISTO" | "LIBERADO";

export const ESTADOS_DE_EXPEDIENTE: readonly EstadoDeExpediente[] = [
  "EN_INTEGRACION",
  "LISTO",
  "LIBERADO",
];

export const ETIQUETA_ESTADO_EXPEDIENTE: Record<EstadoDeExpediente, string> = {
  EN_INTEGRACION: "En integración",
  LISTO: "Listo para liberar",
  LIBERADO: "Liberado",
};

export const TONO_ESTADO_EXPEDIENTE: Record<EstadoDeExpediente, TonoChip> = {
  EN_INTEGRACION: "ambar",
  LISTO: "azul",
  LIBERADO: "verde",
};

/** Documentos recibidos del checklist. */
export function documentosRecibidos(
  expediente: Pick<ExpedienteAduanal, "documentos">,
): number {
  return expediente.documentos.filter((d) => d.recibidoEn !== undefined).length;
}

/** Liberado si tiene `liberadoEn`; listo con los siete documentos; si no, en integración. */
export function estadoDeExpediente(
  expediente: Pick<ExpedienteAduanal, "documentos" | "liberadoEn">,
): EstadoDeExpediente {
  if (expediente.liberadoEn !== undefined) return "LIBERADO";
  return pendientesDe(expediente).length === 0 ? "LISTO" : "EN_INTEGRACION";
}

/** Los documentos que faltan, en el orden del checklist, con su tarea. */
export function pendientesDe(
  expediente: Pick<ExpedienteAduanal, "documentos">,
): { tipo: TipoDeDocumentoAduanal; leyenda: string }[] {
  return DOCUMENTOS_ADUANALES.filter(
    (tipo) =>
      !expediente.documentos.some((d) => d.tipo === tipo && d.recibidoEn !== undefined),
  ).map((tipo) => ({ tipo, leyenda: TAREA_DE_DOCUMENTO[tipo] }));
}

function soloDigitos(texto: string): string {
  return texto.replace(/[\s.]/g, "");
}

/** Pedimento: 15 dígitos (año, aduana, patente y numeración), con o sin espacios. */
export function validarPedimento(texto: string): boolean {
  return /^\d{15}$/.test(soloDigitos(texto));
}

/** El pedimento con sus espacios de formato: "26 47 3807 6001234". */
export function formatearPedimento(texto: string): string {
  const d = soloDigitos(texto);
  return `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 8)} ${d.slice(8)}`;
}

/** Fracción arancelaria: 8 dígitos, o 10 con el número de identificación comercial; acepta puntos y espacios. */
export function validarFraccion(texto: string): boolean {
  return /^(\d{8}|\d{10})$/.test(soloDigitos(texto));
}

/** La fracción con sus puntos: "4015.19.99" o "4015.19.99.01". */
export function formatearFraccion(texto: string): string {
  const d = soloDigitos(texto);
  const base = `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}`;
  return d.length === 10 ? `${base}.${d.slice(8)}` : base;
}

export type Posibilidad = { puede: true } | { puede: false; motivo: string };

/** Mensajes de las reglas de captura: los usan el servicio y el formulario. */
export const MENSAJE_PEDIMENTO_INVALIDO =
  "El pedimento lleva 15 dígitos: año, aduana, patente y numeración.";
export const MENSAJE_FRACCION_INVALIDA =
  "La fracción arancelaria lleva 8 dígitos, o 10 con el número de identificación comercial.";

/** Un expediente liberado ya no cambia. */
export function puedeModificar(
  expediente: Pick<ExpedienteAduanal, "liberadoEn" | "referencia">,
): Posibilidad {
  return expediente.liberadoEn === undefined
    ? { puede: true }
    : {
        puede: false,
        motivo: `El expediente ${expediente.referencia} ya está liberado: no se modifica.`,
      };
}

/**
 * ¿Se puede marcar el documento como recibido? Un expediente liberado ya no
 * cambia; el pedimento exige su número y la clasificación, su fracción.
 */
export function puedeMarcar(
  expediente: Pick<
    ExpedienteAduanal,
    "liberadoEn" | "pedimento" | "fraccionArancelaria" | "referencia"
  >,
  tipo: TipoDeDocumentoAduanal,
): Posibilidad {
  const modificable = puedeModificar(expediente);
  if (!modificable.puede) return modificable;
  if (tipo === "PEDIMENTO" && !validarPedimento(expediente.pedimento ?? "")) {
    return { puede: false, motivo: MENSAJE_PEDIMENTO_INVALIDO };
  }
  if (
    tipo === "CLASIFICACION_ARANCELARIA" &&
    !validarFraccion(expediente.fraccionArancelaria ?? "")
  ) {
    return { puede: false, motivo: MENSAJE_FRACCION_INVALIDA };
  }
  return { puede: true };
}

/** Se libera con el checklist completo y una sola vez. */
export function puedeLiberar(
  expediente: Pick<ExpedienteAduanal, "documentos" | "liberadoEn" | "referencia">,
): Posibilidad {
  const estado = estadoDeExpediente(expediente);
  if (estado === "LIBERADO") {
    return {
      puede: false,
      motivo: `El expediente ${expediente.referencia} ya está liberado.`,
    };
  }
  if (estado === "EN_INTEGRACION") {
    const faltan = pendientesDe(expediente).length;
    return {
      puede: false,
      motivo: `Para liberar hay que completar el checklist: ${formatCantidad(faltan, "documento pendiente", "documentos pendientes")}.`,
    };
  }
  return { puede: true };
}

export interface IndicadoresDeExpedientes {
  enIntegracion: number;
  listos: number;
  liberados: number;
  /** Documentos que faltan en los expedientes sin liberar. */
  documentosPendientes: number;
}

/** Las tarjetas de la pantalla de expedientes. */
export function indicadoresDeExpedientes(
  expedientes: readonly ExpedienteAduanal[],
): IndicadoresDeExpedientes {
  const cuantos = (estado: EstadoDeExpediente) =>
    expedientes.filter((x) => estadoDeExpediente(x) === estado).length;
  return {
    enIntegracion: cuantos("EN_INTEGRACION"),
    listos: cuantos("LISTO"),
    liberados: cuantos("LIBERADO"),
    documentosPendientes: expedientes
      .filter((x) => x.liberadoEn === undefined)
      .reduce((suma, x) => suma + pendientesDe(x).length, 0),
  };
}

/** Prefijo del folio de un expediente aduanal (EXP-2026-0001). */
export const PREFIJO_FOLIO_EXPEDIENTE = "EXP";
