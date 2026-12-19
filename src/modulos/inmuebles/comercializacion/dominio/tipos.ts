import type { TipoPersona } from "@/modulos/catalogos";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { Giro, ReglaActualizacion } from "../../dominio/tipos";
import type { OrigenDeProspecto } from "../../operacion/dominio/tipos";

/** Prospecto capturado en la propia cotización (decisión 3); su giro es el de la cotización. */
export interface ProspectoRenta {
  nombre: string;
  /** Puede faltar mientras se cotiza; para generar el contrato debe ser válido. */
  rfc?: string;
  tipoPersona: TipoPersona;
  /** Teléfono o correo de quien atiende la negociación. */
  contacto?: string;
  /** Por dónde llegó (sub-plan 12, decisión 15). */
  origen?: OrigenDeProspecto;
  /** La campaña que lo trajo; siempre de la sucursal de la cotización. */
  campanaId?: string;
}

/** A quién se le cotiza: un cliente del catálogo o un prospecto. */
export type DestinatarioCotizacion =
  | { tipo: "CLIENTE"; clienteId: string }
  | { tipo: "PROSPECTO"; prospecto: ProspectoRenta };

export type EstadoCotizacion = "BORRADOR" | "ENVIADA" | "CONTRATO_GENERADO" | "CANCELADA";

/** Documentos del expediente del arrendatario; cuáles se exigen depende del tipo de persona. */
export type TipoDocumentoExpediente =
  | "IDENTIFICACION"
  | "CONSTANCIA_FISCAL"
  | "COMPROBANTE_DOMICILIO"
  | "ACTA_CONSTITUTIVA"
  | "PODER_REPRESENTANTE";

/** Un documento entregado, con su archivo si se adjuntó. */
export interface DocumentoExpediente {
  tipo: TipoDocumentoExpediente;
  entregadoEl: FechaISO;
  adjunto?: ArchivoAdjunto;
}

/** Una renta ofrecida: la primera al crear la cotización y una más en cada renegociación. */
export interface OfertaRenta {
  momento: MomentoISO;
  vendedorId: string;
  rentaMensual: number;
  plazoMeses: number;
  mesesGracia: number;
}

/** Cotización de renta de un local (decisión 4). */
export interface CotizacionRenta extends EntidadDeSucursal {
  /** `CRE-AAAA-NNNN`. */
  folio: string;
  localId: string;
  destinatario: DestinatarioCotizacion;
  giro: Giro;
  nombreComercial: string;
  rentaMensual: number;
  plazoMeses: number;
  depositoMeses: number;
  mesesGracia: number;
  inicioContrato: FechaISO;
  reglaPactada: ReglaActualizacion;
  emitidaEl: FechaISO;
  /** Al crearla, emisión más 15 días; cada envío la renueva a envío más 15 días. */
  vigenteHasta: FechaISO;
  /** Se fija al enviarla: 72 horas después; se limpia al vencer o al generar el contrato. */
  apartadoHasta?: MomentoISO;
  vendedorId: string;
  estado: EstadoCotizacion;
  ofertas: OfertaRenta[];
  expediente: DocumentoExpediente[];
  /** Nombre del aval o número de la fianza. */
  aval?: string;
}

/** Términos económicos que se ofrecen y se renegocian. */
export type TerminosRenta = Pick<
  CotizacionRenta,
  "rentaMensual" | "plazoMeses" | "depositoMeses" | "mesesGracia"
>;

export type IdCandado =
  "COTIZACION_OFICIAL" | "PRECIO_MINIMO" | "DISPONIBILIDAD" | "EXPEDIENTE" | "AVAL";

/** `EXCEPCION`: la renta está bajo el mínimo pero una excepción autorizada la cubre. */
export type EstadoCandado = "CUMPLE" | "EXCEPCION" | "FALLA";

export interface Candado {
  id: IdCandado;
  nombre: string;
  estado: EstadoCandado;
  /** El porqué del estado, para mostrarlo junto al candado. */
  detalle: string;
}
