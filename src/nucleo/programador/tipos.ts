import type { IdSolucion } from "../modulos/soluciones";
import type { IdModulo } from "../modulos/tipos";
import type { Entidad, FechaISO } from "../tipos";

/** Tarea que el programador corre como mucho una vez por día. */
export interface TareaProgramada {
  /** `"<modulo>.<nombre>"`. */
  clave: string;
  etiqueta: string;
  modulo: IdModulo;
  /** Si la trae, la tarea solo corre con esa solución prendida. */
  solucion?: IdSolucion;
  /** Devuelve el resumen de lo que hizo; corre una vez por sucursal. */
  ejecutar(hoy: FechaISO): Promise<string>;
}

/** Una corrida de una tarea: una sola fila junta el resumen de todas las sucursales. */
export interface EjecucionTarea extends Entidad {
  clave: string;
  fecha: FechaISO;
  resumen: string;
  /** `false` cuando alguien la lanzó con «Ejecutar ahora». */
  automatica: boolean;
}
