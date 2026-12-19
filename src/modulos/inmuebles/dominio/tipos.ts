import type { Coordenadas } from "@/nucleo/geo";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/** Cuándo se aplica la regla: el 1 de enero o en el aniversario de la renta. */
export type CuandoAplica = "ENERO" | "ANIVERSARIO";

/** Automático: la actualización aplica el cambio; semiautomático: lo deja por aprobar. */
export type ModoRegla = "AUTOMATICO" | "SEMIAUTOMATICO";

/** Regla de actualización anual de precios de un local o, por omisión, de una plaza. */
export type ReglaActualizacion = { cuando: CuandoAplica; modo: ModoRegla } & (
  | { tipo: "INPC" }
  /** INPC más `puntos` puntos porcentuales. */
  | { tipo: "INPC_PTS"; puntos: number }
  /** Un porcentaje fijo cada año. */
  | { tipo: "VALOR_FIJO"; porcentajeFijo: number }
);

export type TipoRegla = ReglaActualizacion["tipo"];

/** De dónde sale la regla guardada en el local: la de su plaza o una propia. */
export type OrigenRegla = "HEREDADA" | "PERSONALIZADA";

export type EstatusPlaza = "EN_OPERACION" | "PREVENTA";

export interface Planta {
  id: string;
  nombre: string;
}

export interface Plaza extends EntidadDeSucursal {
  nombre: string;
  ciudad: string;
  /** Estado de la república. */
  estado: string;
  estatus: EstatusPlaza;
  coordenadas: Coordenadas;
  direccion?: string;
  plantas: Planta[];
  /** Regla que heredan los locales sin regla propia. */
  reglaDefault: ReglaActualizacion;
  /** Porcentaje de la renta planeada que debe lograrse con la renta contratada. */
  metaCumplimientoPct: number;
}

export type EstatusLocal = "DISPONIBLE" | "OCUPADO" | "EN_COTIZACION" | "PREVENTA";

export type Giro = "alimentos" | "bienestar" | "moda" | "salud" | "servicios";

/** Rectángulo del local sobre el lienzo de su planta (unidades del SVG). */
export interface Geometria {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Serie del historial de precios: la lista o el mínimo autorizado. */
export type ConceptoPrecio = "LISTA" | "MINIMO";

export interface RegistroPrecio {
  fecha: FechaISO;
  precio: number;
  motivo: string;
  concepto: ConceptoPrecio;
}

export interface Local extends EntidadDeSucursal {
  plazaId: string;
  plantaId: string;
  codigo: string;
  estatus: EstatusLocal;
  areaM2: number;
  /** Precio de lista mensual. */
  precioVigente: number;
  /** Piso autorizado: la lista nunca queda debajo. */
  precioMinimo: number;
  /** Renta del plan de ingresos; base del cumplimiento contra la meta. */
  rentaPlaneada: number;
  /** Regla efectiva: nadie la vuelve a calcular al leer. */
  regla: ReglaActualizacion;
  origenRegla: OrigenRegla;
  geometria: Geometria;
  /** Arrendatario: un cliente del catálogo (la razón social). */
  clienteId?: string;
  /** Nombre del negocio en el local, p. ej. «Farmacia del Centro». */
  nombreComercial?: string;
  giro?: Giro;
  /** Local ancla de la plaza. */
  ancla?: boolean;
  /** Fecha en que quedó libre (solo disponibles). */
  libreDesde?: FechaISO;
  historial: RegistroPrecio[];
}

export type EstadoContrato =
  "BORRADOR" | "EN_FIRMA" | "VIGENTE" | "TERMINADO" | "CANCELADO";

export interface ContratoRenta extends EntidadDeSucursal {
  /** `CTR-AAAA-NNNN`. */
  folio: string;
  localId: string;
  clienteId: string;
  inicio: FechaISO;
  fin: FechaISO;
  rentaMensual: number;
  estado: EstadoContrato;
  cotizacionId?: string;
  /** El contrato que este renueva. */
  contratoAnteriorId?: string;
  depositoMeses: number;
  mesesGracia: number;
  reglaPactada: ReglaActualizacion;
}

export type OrigenCambio = "ANUAL" | "LIBERACION";

export type EstadoCambio = "PENDIENTE" | "APROBADO" | "RECHAZADO";

/** Cambio de lista y mínimo de un local para un año. */
export interface CambioDePrecio extends EntidadDeSucursal {
  localId: string;
  anio: number;
  precioActual: number;
  precioPropuesto: number;
  minimoActual: number;
  minimoPropuesto: number;
  /** Variación de la lista, en porcentaje con dos decimales. */
  variacionPct: number;
  origen: OrigenCambio;
  estado: EstadoCambio;
  /** Usuario que lo resolvió, o `"sistema"` si lo aplicó la actualización. */
  resueltoPor?: string;
  comentario?: string;
}

/**
 * Foto de la ocupación de una plaza al cierre de un mes. Se guarda aparte porque
 * el local solo conoce su estatus de hoy; con ella se responde el histórico.
 */
export interface OcupacionMensual extends EntidadDeSucursal {
  plazaId: string;
  /** «AAAA-MM». */
  mes: string;
  /** Locales de la plaza ese mes. */
  locales: number;
  /** Locales ocupados ese mes. */
  ocupados: number;
}
