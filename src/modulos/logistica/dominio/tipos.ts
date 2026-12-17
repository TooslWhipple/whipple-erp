import type { TonoChip } from "@/components/shared";
import type { Entidad, EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/* Entidades de rutas y logística (decisiones 2 y 3 del sub-plan). */

/** Hora del día en formato de 24 horas: "HH:MM". */
export type HoraDelDia = string;

/** Reparto: paradas de pedidos abiertos con una unidad. Visitas: clientes de un vendedor. */
export type TipoDeRuta = "REPARTO" | "VISITAS";

export type EstadoRuta =
  "PROGRAMADA" | "EN_CURSO" | "COMPLETADA" | "INCOMPLETA" | "CANCELADA";

/** `ENTREGADA` y `NO_ENTREGADA` son de reparto; `VISITADA` y `OMITIDA`, de visitas. */
export type EstadoParada =
  "PENDIENTE" | "EN_CURSO" | "ENTREGADA" | "NO_ENTREGADA" | "VISITADA" | "OMITIDA";

/** Cómo puede quedar una parada resuelta. */
export type ResultadoDeParada = Exclude<EstadoParada, "PENDIENTE" | "EN_CURSO">;

export interface ParadaDeRuta {
  /** "p-<orden>", único dentro de su ruta. */
  id: string;
  /** 1..N */
  orden: number;
  clienteId: string;
  /** Solo en reparto. */
  pedidoId?: string;
  /** "Entrega del pedido PED-…" o el de la agenda. */
  motivo: string;
  estado: EstadoParada;
  llegadaReal?: HoraDelDia;
  /** Obligatorio en `NO_ENTREGADA`. */
  motivoDeCierre?: string;
}

export interface RutaDeReparto extends EntidadDeSucursal {
  /** RUT-AAAA-NNNN */
  folio: string;
  tipo: TipoDeRuta;
  fecha: FechaISO;
  nombre: string;
  estado: EstadoRuta;
  salida: HoraDelDia;
  salidaReal?: HoraDelDia;
  /** Id de usuario: el operador de reparto o el vendedor de las visitas. */
  operadorId?: string;
  /** Solo en reparto. */
  unidadId?: string;
  paradas: ParadaDeRuta[];
  /** Lo enciende la app de asesores (11b). */
  sinSenal?: boolean;
}

/** Vehículo de reparto; no confundir con `Unidad`, la unidad de medida de catálogos. */
export interface UnidadDeReparto extends EntidadDeSucursal {
  /** "U-03" */
  clave: string;
  descripcion: string;
  placa: string;
}

/** Fila única con lo que cuesta moverse (decisión 8). */
export interface ParametrosDeTraslado extends Entidad {
  costoPorKm: number;
  rendimientoKmPorLitro: number;
  presupuestoGasolinaMes: number;
  topeGasolinaMes: number;
}

export const ETIQUETA_ESTADO_RUTA: Readonly<Record<EstadoRuta, string>> = {
  PROGRAMADA: "Programada",
  EN_CURSO: "En curso",
  COMPLETADA: "Completada",
  INCOMPLETA: "Incompleta",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_RUTA: Readonly<Record<EstadoRuta, TonoChip>> = {
  PROGRAMADA: "azul",
  EN_CURSO: "morado",
  COMPLETADA: "verde",
  INCOMPLETA: "ambar",
  CANCELADA: "neutro",
};

export const ETIQUETA_ESTADO_PARADA: Readonly<Record<EstadoParada, string>> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En el lugar",
  ENTREGADA: "Entregada",
  NO_ENTREGADA: "No entregada",
  VISITADA: "Visitada",
  OMITIDA: "Omitida",
};

export const TONO_ESTADO_PARADA: Readonly<Record<EstadoParada, TonoChip>> = {
  PENDIENTE: "neutro",
  EN_CURSO: "azul",
  ENTREGADA: "verde",
  NO_ENTREGADA: "rojo",
  VISITADA: "verde",
  OMITIDA: "ambar",
};

export const ETIQUETA_TIPO_RUTA: Readonly<Record<TipoDeRuta, string>> = {
  REPARTO: "Reparto",
  VISITAS: "Visitas",
};
