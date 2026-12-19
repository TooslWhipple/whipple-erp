import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { Coordenadas } from "@/nucleo/geo";
import type { Entidad, EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/** Las seis etapas de un desarrollo, en orden (las de finco). */
export type EtapaDesarrollo =
  "PROSPECCION" | "DUE_DILIGENCE" | "PERMISOS" | "CONSTRUCCION" | "PREVENTA" | "ABIERTO";

export type Semaforo = "VERDE" | "AMARILLO" | "ROJO";

export interface Hito {
  id: string;
  titulo: string;
  fecha: FechaISO;
  cumplido: boolean;
}

/**
 * Terreno en desarrollo (decisión 14). Las manzanas no se guardan: la
 * cuadrícula sale de agrupar sus lotes por manzana.
 */
export interface Desarrollo extends EntidadDeSucursal {
  nombre: string;
  ciudad: string;
  etapa: EtapaDesarrollo;
  /** Avance total del desarrollo, de 0 a 100; mover de etapa no lo reinicia. */
  avancePct: number;
  inicio: FechaISO;
  fechaObjetivo: FechaISO;
  responsableId: string;
  areaM2: number;
  costoAdquisicion: number;
  /** Liga opcional al proyecto de obra. */
  proyectoId?: string;
  hitos: Hito[];
}

export type UsoLote = "HABITACIONAL" | "COMERCIAL" | "MIXTO";

export type EstadoLote = "DISPONIBLE" | "APARTADO" | "VENDIDO" | "ESCRITURADO";

export type TipoDocumentoLote = "ESCRITURA" | "PREDIAL" | "PLANO";

/** Un documento entregado del expediente del lote, con su archivo si se adjuntó. */
export interface DocumentoLote {
  tipo: TipoDocumentoLote;
  entregadoEl: FechaISO;
  adjunto?: ArchivoAdjunto;
}

/** Un cambio de estado del lote: quién, cuándo y qué. */
export interface MovimientoLote {
  momento: MomentoISO;
  estado: EstadoLote;
  usuarioId: string;
  nota: string;
}

/** Lote de un desarrollo (decisión 15). */
export interface Lote extends EntidadDeSucursal {
  desarrolloId: string;
  manzana: number;
  numero: number;
  /** «M3-L7». */
  clave: string;
  superficieM2: number;
  uso: UsoLote;
  precio: number;
  estado: EstadoLote;
  clienteId?: string;
  vendedorId?: string;
  /** Área o persona a cargo, p. ej. «Área comercial». */
  responsable: string;
  apartadoHasta?: FechaISO;
  expediente: DocumentoLote[];
  historial: MovimientoLote[];
}

/**
 * Qué marca una geocerca: una zona donde conviene crecer, una donde no se
 * compra (área protegida, zona federal o de riesgo) o una de plusvalía.
 */
export type TipoGeocerca = "INTERES" | "RESTRICCION" | "PLUSVALIA";

/** Zona dibujada sobre el mapa contra la que se evalúa cada terreno. No es de sucursal. */
export interface Geocerca extends Entidad {
  nombre: string;
  tipo: TipoGeocerca;
  /** Contorno cerrado: el último vértice repite el primero. */
  poligono: Coordenadas[];
  /** Por qué existe la zona. */
  nota: string;
}
