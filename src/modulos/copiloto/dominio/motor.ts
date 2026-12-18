import type { TonoChip } from "@/components/shared";
import { normalizarBusqueda } from "@/nucleo/formato";
import { solucionDe, type IdSolucion } from "@/nucleo/modulos/soluciones";

/*
 * Motor de los copilotos (decisión 52 del catálogo 88, firmas en C9.8). No hay
 * modelo de lenguaje: cada copiloto trae un catálogo de intenciones y la
 * pregunta se empareja contando palabras clave. Puro y sin React.
 */

export type PerfilDeCopiloto =
  "DIRECCION" | "VENDEDOR" | "SUPERVISOR" | "COMPRAS" | "FISCAL" | "COMERCIAL" | "PLAZAS";

/** Pantalla que respalda la respuesta. */
export interface FuenteDeRespuesta {
  etiqueta: string;
  ruta: string;
}

export interface FilaDeRespuesta {
  etiqueta: string;
  valor: string;
  tono?: TonoChip;
  /** Fracción de 0 a 1. */
  progreso?: number;
}

export interface RespuestaDelCopiloto {
  titulo: string;
  resumen: string;
  filas: readonly FilaDeRespuesta[];
  fuentes: readonly FuenteDeRespuesta[];
  /** Nombres de las soluciones que hay que prender para responder completo. */
  faltantes: readonly string[];
}

export interface Intencion<C> {
  id: string;
  pregunta: string;
  grupo: string;
  /** Ya normalizadas (sin acentos y en minúsculas); raíces cuando conviene. */
  claves: readonly string[];
  /** Sin perfiles, es de todos. */
  perfiles?: readonly PerfilDeCopiloto[];
  permiso?: string;
  responder(contexto: C): RespuestaDelCopiloto;
}

/**
 * La intención con más claves contenidas en la pregunta; en empate, la primera
 * del catálogo. Sin ninguna coincidencia, `undefined`.
 */
export function emparejar<C>(
  pregunta: string,
  intenciones: readonly Intencion<C>[],
): Intencion<C> | undefined {
  const texto = normalizarBusqueda(pregunta);
  let mejor: Intencion<C> | undefined;
  let aciertosDelMejor = 0;
  for (const intencion of intenciones) {
    const aciertos = intencion.claves.filter((clave) => texto.includes(clave)).length;
    if (aciertos > aciertosDelMejor) {
      mejor = intencion;
      aciertosDelMejor = aciertos;
    }
  }
  return mejor;
}

/** Lo que el perfil y los permisos dejan preguntar: lo demás ni se sugiere ni se contesta. */
export function intencionesVisibles<C>(
  intenciones: readonly Intencion<C>[],
  perfil: PerfilDeCopiloto,
  puede: (permiso: string) => boolean,
): Intencion<C>[] {
  return intenciones.filter(
    (intencion) =>
      (intencion.perfiles === undefined || intencion.perfiles.includes(perfil)) &&
      (intencion.permiso === undefined || puede(intencion.permiso)),
  );
}

/** Los grupos de las intenciones, sin repetir y en el orden del catálogo. */
export function temasDe<C>(intenciones: readonly Intencion<C>[]): string[] {
  return [...new Set(intenciones.map((intencion) => intencion.grupo))];
}

/** La respuesta cuando la solución que trae el dato está apagada. */
export function faltaPrender(solucion: IdSolucion, titulo: string): RespuestaDelCopiloto {
  const { nombre } = solucionDe(solucion);
  return {
    titulo,
    resumen: `Para responder falta prender «${nombre}».`,
    filas: [],
    fuentes: [],
    faltantes: [nombre],
  };
}

/** La respuesta cuando la fuente está prendida pero no hay nada que contar. */
export function sinDato(titulo: string, resumen: string): RespuestaDelCopiloto {
  return { titulo, resumen, filas: [], fuentes: [], faltantes: [] };
}
