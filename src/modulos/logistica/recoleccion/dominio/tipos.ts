import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Entidades de las rutas de recolección (Contrato del sub-plan 11c). Un
 * servicio de recolección es una parada de una ruta de `logistica`
 * (decisión 2): guarda el id de la ruta y nada de su unidad ni de su folio.
 */

/** Serie de folios de los servicios: REC-AAAA-NNNN. */
export const PREFIJO_FOLIO_RECOLECCION = "REC";

/** De `is_dangerous` en el sistema de origen; literal de la captura (decisión 6). */
export type ClasificacionDeResiduo = "MANEJO_ESPECIAL" | "PELIGROSO";

export type IdResiduo =
  "carton" | "basura" | "plastico" | "madera" | "aceite-usado" | "solventes" | "estopas";

export interface TipoDeResiduo {
  id: IdResiduo;
  nombre: string;
  clasificacion: ClasificacionDeResiduo;
  /** Kg de CO2e por kg recolectado (decisión 7). */
  factorCo2e: number;
}

/** Los kilos pesados de un tipo de residuo al recolectar. */
export interface PartidaDeResiduo {
  tipo: IdResiduo;
  kg: number;
}

/** Ciclo de trazabilidad (decisión 5), con `CANCELADO` fuera del ciclo. */
export type EstadoDeServicio =
  | "PENDIENTE"
  | "ASIGNADO"
  | "EN_CAMINO"
  | "RECOLECTADO"
  | "EN_ALMACEN"
  | "SALIO_DE_ALMACEN"
  | "EN_PLANTA"
  | "CANCELADO";

/** Un hito de la línea de tiempo, de `RECOLECTADO` en adelante. */
export interface HitoDeServicio {
  estado: EstadoDeServicio;
  momento: MomentoISO;
}

export interface ServicioDeRecoleccion extends EntidadDeSucursal {
  /** REC-AAAA-NNNN */
  folio: string;
  clienteId: string;
  /** Fecha programada. */
  fecha: FechaISO;
  /** Lo que se va a recoger. */
  tiposDeResiduo: IdResiduo[];
  /** Pesadas al recolectar; vacío antes. */
  partidas: PartidaDeResiduo[];
  estado: EstadoDeServicio;
  /** Id de una `RutaDeReparto` del sub-plan 11. */
  rutaId?: string;
  /** Uno por estado alcanzado desde `RECOLECTADO`. */
  hitos: HitoDeServicio[];
  motivoDeCancelacion?: string;
  notas?: string;
}
