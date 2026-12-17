import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/*
 * Servicios contratados (sub-plan 16, decisiones 1 a 3): arrendamientos,
 * proyectos y servicios bajo contrato con sus seis etapas. Diseño propio, por
 * validar con Allan.
 */

export type TipoDeServicio =
  "ARRENDAMIENTO" | "PROYECTO_BAJO_CONTRATO" | "SERVICIO_BAJO_CONTRATO";

export type LineaDeServicio =
  "RENTA_DE_EQUIPO" | "INSTALACION" | "MANTENIMIENTO" | "INSPECCION";

export type IdEtapaDeServicio =
  "CONTRATO" | "ORDEN" | "SITIO" | "INSTALACION" | "DEVOLUCION" | "EVIDENCIAS";

/** Lo que se guarda de una etapa. «Atención» no se guarda: se deriva de la fecha plan. */
export type EstadoDeEtapa = "PENDIENTE" | "EN_CURSO" | "COMPLETA";

export interface EtapaDeServicio {
  etapa: IdEtapaDeServicio;
  estado: EstadoDeEtapa;
  fechaPlan: FechaISO;
  /** Solo en una etapa completa: el día en que se completó. */
  fechaReal?: FechaISO;
  nota?: string;
  evidencia: ArchivoAdjunto[];
}

/** Lo que el servicio requiere y cuánto ya se surtió. */
export interface PartidaDeServicio {
  id: string;
  descripcion: string;
  requerido: number;
  surtido: number;
}

export interface ServicioContratado extends EntidadDeSucursal {
  /** «SRV-AAAA-NNNN». */
  folio: string;
  tipo: TipoDeServicio;
  nombre: string;
  clienteId: string;
  zona: string;
  linea: LineaDeServicio;
  responsableId: string;
  /** Proyecto ligado, si el servicio forma parte de una obra. */
  proyectoId?: string;
  inicio: FechaISO;
  fin: FechaISO;
  importe: number;
  /** Equipos (activos de mantenimiento) que el servicio ocupa. */
  activoIds: string[];
  partidas: PartidaDeServicio[];
  /** Exactamente seis, en el orden de `ETAPAS_DE_SERVICIO`. */
  etapas: EtapaDeServicio[];
}
