import type { EntidadDeSucursal, FechaISO, Moneda, MomentoISO } from "@/nucleo/tipos";

/*
 * Tipos de comercio exterior (sub-plan 15 del catálogo 88): embarques con sus
 * contenedores, el expediente aduanal de cada uno y sus costos logísticos.
 * Todo vive en colecciones propias ligadas por id: la orden de compra y el
 * proveedor no cambian de forma (C8.6 del paraguas).
 */

/** El ciclo de un embarque, del proveedor al almacén (decisión 2). */
export type EstadoDeEmbarque =
  | "FABRICACION"
  | "PUERTO_ORIGEN"
  | "EN_TRANSITO"
  | "EN_ADUANA"
  | "TERRESTRE"
  | "ENTREGADO"
  | "CERRADO";

/** Medida del contenedor: 20 pies, 40 pies o 40 pies high cube. */
export type TipoDeContenedor = "20" | "40" | "40HC";

export interface Contenedor {
  numero: string;
  tipo: TipoDeContenedor;
}

/** Una entrada de la bitácora del embarque: cada cambio de estado deja una. */
export interface EventoDeEmbarque {
  momento: MomentoISO;
  estado: EstadoDeEmbarque;
  texto: string;
  usuarioId: string;
}

export interface Embarque extends EntidadDeSucursal {
  /** `SHP-AAAA-NNNN`. */
  referencia: string;
  proveedor: string;
  mercancia: string;
  naviera: string;
  booking: string;
  bl: string;
  puertoOrigen: string;
  puertoDestino: string;
  etd: FechaISO;
  eta: FechaISO;
  estado: EstadoDeEmbarque;
  /** Día en que entró al estado actual: base de la alerta de aduana. */
  estadoDesde: FechaISO;
  contenedores: Contenedor[];
  /** Liga opcional a una orden de compra (decisión 5). */
  ordenCompraId?: string;
  bitacora: EventoDeEmbarque[];
}

export type TipoDeDocumentoAduanal =
  | "FACTURA_COMERCIAL"
  | "LISTA_DE_EMPAQUE"
  | "CONOCIMIENTO_DE_EMBARQUE"
  | "CERTIFICADO_DE_ORIGEN"
  | "CLASIFICACION_ARANCELARIA"
  | "PEDIMENTO"
  | "PAGO_DE_CONTRIBUCIONES";

/** Un documento del checklist y el día en que se recibió. */
export interface DocumentoAduanal {
  tipo: TipoDeDocumentoAduanal;
  recibidoEn?: FechaISO;
}

/** Uno por embarque (decisión 8); su estado se deriva, no se guarda. */
export interface ExpedienteAduanal extends EntidadDeSucursal {
  /** `EXP-AAAA-NNNN`. */
  referencia: string;
  embarqueId: string;
  agenteAduanal: string;
  mercanciaDescrita: string;
  pedimento?: string;
  fraccionArancelaria?: string;
  documentos: DocumentoAduanal[];
  liberadoEn?: FechaISO;
}

export type ConceptoDeCosto =
  | "FLETE_MARITIMO"
  | "FLETE_TERRESTRE"
  | "SEGURO"
  | "AGENTE_ADUANAL"
  | "IMPUESTOS_Y_DERECHOS"
  | "ALMACENAJE_Y_DEMORAS"
  | "MANIOBRAS";

/** Una por embarque y concepto (decisión 9); el real llega al facturarse. */
export interface LineaDeCosto extends EntidadDeSucursal {
  embarqueId: string;
  concepto: ConceptoDeCosto;
  moneda: Moneda;
  /** Pesos por unidad de `moneda`: 1 en pesos. */
  tipoCambio: number;
  presupuesto: number;
  real?: number;
  fechaReal?: FechaISO;
}
