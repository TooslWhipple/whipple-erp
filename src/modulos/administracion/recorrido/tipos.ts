import type { IdPaquete } from "@/nucleo/modulos/paquetes";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

/*
 * Tipos del Recorrido de demo: el guion que sigue quien presenta, por
 * paquete. Son datos planos; la pantalla los filtra con `vistaDeRecorrido`.
 */

/** Un paso del guion: una pantalla del menú, quién la enseña y qué se dice. */
export interface PasoDeRecorrido {
  /** Único dentro de su flujo. */
  id: string;
  /** La solución de la pantalla, tal como la declara el menú. */
  solucion: IdSolucion;
  /** Exactamente la ruta de una pantalla del menú, sin parámetros. */
  ruta: string;
  /** Usuario demo sugerido ("usr-005"). */
  usuarioId: string;
  /** Una instrucción corta para quien presenta. */
  queHacer: string;
  /** Lo que se dice en voz alta, en lenguaje de negocio. */
  frase: string;
  /** Otras soluciones que deben estar prendidas para que el paso tenga sentido. */
  requiereTambien?: readonly IdSolucion[];
  /** «Diseño propio, por validar con Allan». */
  porValidar?: true;
}

/** Una secuencia de pasos con título; varios paquetes la reusan. */
export interface FlujoDeRecorrido {
  /** Único en todo el archivo de datos. */
  id: string;
  titulo: string;
  /** Por qué importa este flujo, en una frase. */
  gancho: string;
  pasos: readonly PasoDeRecorrido[];
}

/** El recorrido de un paquete: su frase, su diferenciador y sus flujos en orden. */
export interface RecorridoDePaquete {
  paquete: IdPaquete;
  /** Lo que se dice al abrir el giro. */
  frase: string;
  /** Qué gana este tipo de empresa frente a su sistema actual. */
  diferenciador: string;
  flujos: readonly FlujoDeRecorrido[];
}
