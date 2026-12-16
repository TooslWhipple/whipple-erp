import type { Proyecto } from "@/modulos/proyectos";
import type { Coordenadas } from "@/nucleo/geo";
import type { EntidadDeSucursal } from "@/nucleo/tipos";

/** Una obra es un proyecto ubicado; una base u oficina no lleva proyecto. */
export type TipoUbicacion = "OBRA" | "BASE" | "OFICINA";

/** Un punto de la operación en el mapa: dónde está y a qué zona pertenece. */
export interface UbicacionOperativa extends EntidadDeSucursal {
  tipo: TipoUbicacion;
  nombre: string;
  /** Texto libre (Norte, Centro, Occidente…), independiente de la sucursal. */
  zona: string;
  coordenadas: Coordenadas;
  /** Solo en una obra: el proyecto que se ubica. */
  proyectoId?: string;
}

/** Semáforo de avance de una obra: ejercido contra presupuesto y contra el tiempo. */
export type SemaforoOperativo = "EN_RITMO" | "ATENCION" | "POR_AGOTARSE" | "POR_VALIDAR";

/** Cifras de una obra, con la regla de `resumenFinanciero` de obra (solo MXN, sin canceladas). */
export interface IndicadoresObra {
  /** Presupuesto de costo, sin IVA. */
  presupuesto: number;
  /** Lo pagado de sus cuentas por pagar. */
  ejercido: number;
  /** Máx(0, presupuesto − ejercido). */
  porEjercer: number;
  /** Lo que el ejercido pasa del presupuesto; cero si no lo pasa. */
  excedente: number;
  /** Total de sus cuentas por cobrar. */
  facturado: number;
  /** Venta del proyecto con IVA. */
  venta: number;
  /** Máx(0, venta − facturado). */
  porFacturar: number;
  /** Ejercido entre presupuesto, como fracción; cero sin presupuesto. */
  porcentajeEjercido: number;
}

/** Tamaño del pin: tercio del presupuesto entre lo visible. */
export type TamanoPin = "sm" | "md" | "lg";

/** Una ubicación de tipo obra unida a su proyecto, con sus cifras y su semáforo. */
export interface ObraOperativa {
  ubicacion: UbicacionOperativa;
  proyecto: Proyecto;
  indicadores: IndicadoresObra;
  semaforo: SemaforoOperativo;
}

/** Suma de las obras de una zona, para la vista Dirección. */
export interface ResumenZona {
  /** La zona sola, o «sucursal|zona» cuando se agrupa por sucursal. */
  clave: string;
  zona: string;
  sucursalId?: string;
  /** Centro de las ubicaciones de sus obras. */
  centro: Coordenadas;
  obras: number;
  presupuesto: number;
  ejercido: number;
  porEjercer: number;
  excedente: number;
  facturado: number;
  porFacturar: number;
  porcentajeEjercido: number;
  /** El semáforo de la peor de sus obras. */
  semaforo: SemaforoOperativo;
}
