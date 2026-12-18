import type { Entidad, EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/*
 * Tipos del módulo de ganadería (decisión 2 del sub-plan 19, C9.8): engorda en
 * corrales con su ciclo, sus pesajes, su bitácora de consumo y las listas de
 * precio semanales. El sub-plan 19b los usa sin cambiarlos.
 */

export type ZonaDeOrigen = "NORTE" | "CENTRO" | "BAJIO";

export type ClaseDeGanado = "A" | "B" | "C";

export type FaseDeAlimentacion = "ADAPTACION" | "DESARROLLO" | "FINALIZACION";

export type TipoDePesaje = "INGRESO" | "REIMPLANTE" | "RUTINA" | "SALIDA";

export type TipoDeLista = "COMPRA" | "VENTA" | "MAIZ";

export type EstadoDeCiclo = "ABIERTO" | "CERRADO";

/** Proveedor de ganado; su clase no se guarda: sale de su zona con `CLASE_POR_ZONA`. */
export interface ProveedorDeGanado extends Entidad {
  nombre: string;
  zona: ZonaDeOrigen;
  activo: boolean;
}

export interface Corral extends EntidadDeSucursal {
  /** Clave visible: "104-A". */
  clave: string;
  /** Cabezas que caben. */
  capacidad: number;
  responsableDeTurno: string;
}

/** Un cambio de fórmula ya hecho; la fase inicial (adaptación) no se guarda. */
export interface CambioDeFase {
  fase: FaseDeAlimentacion;
  fecha: FechaISO;
  responsable: string;
}

export interface CierreDeCiclo {
  fecha: FechaISO;
  cabezasEnRastro: number;
  /** Kilos por cabeza al salir. */
  pesoFinal: number;
  precioVentaPorKilo: number;
  /** Fracción: 0.075 es 7.5 %. */
  margenReal: number;
  comentario?: string;
  usuarioId: string;
}

export interface CicloDeEngorda extends EntidadDeSucursal {
  /** "C-AAAA-NNNN". */
  folio: string;
  corralId: string;
  proveedorId: string;
  zona: ZonaDeOrigen;
  clase: ClaseDeGanado;
  cabezas: number;
  inicio: FechaISO;
  diasDelCiclo: number;
  /** Kilos por cabeza en origen: los que se pagan. */
  pesoOrigen: number;
  /** Kilos por cabeza al llegar al corral. */
  pesoJaula: number;
  /** Kilos por cabeza tras el reposo; si falta, cuenta el de jaula. */
  pesoTrabajo?: number;
  precioCompraPorKilo: number;
  horasEnRuta: number;
  idsDuplicados: number;
  notaIdsDuplicados?: string;
  remisionRecibida: boolean;
  /** Vacío significa adaptación. */
  cambiosDeFase: readonly CambioDeFase[];
  estado: EstadoDeCiclo;
  cierre?: CierreDeCiclo;
}

export interface Pesaje extends EntidadDeSucursal {
  cicloId: string;
  fecha: FechaISO;
  /** Día del ciclo: 0 es el del ingreso. */
  dia: number;
  /** Kilos por cabeza. */
  pesoPromedio: number;
  tipo: TipoDePesaje;
}

export interface ConsumoDiario extends EntidadDeSucursal {
  cicloId: string;
  fecha: FechaISO;
  kgPorCabeza: number;
}

export interface ListaDePrecio extends Entidad {
  tipo: TipoDeLista;
  zona?: ZonaDeOrigen;
  clase?: ClaseDeGanado;
  /** Lunes de la semana. */
  semana: FechaISO;
  precioPorKilo: number;
}
