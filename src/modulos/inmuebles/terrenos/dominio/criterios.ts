import type { TonoChip } from "@/components/shared";
import { normalizarBusqueda } from "@/nucleo/formato";
import { coordenadasCercanas, puntoEnPoligono, type Coordenadas } from "@/nucleo/geo";

import type { Desarrollo, Geocerca, Semaforo, TipoGeocerca } from "./tipos";

/*
 * Análisis de terreno contra geocercas (brief de finco, punto 11). Es un
 * semáforo aparte del de avance (`semaforoDesarrollo`): este dice si el lugar
 * conviene, aquel si la obra va en tiempo. Los criterios son de ejemplo de la
 * demo y viven solo aquí.
 */

export const ETIQUETA_TIPO_GEOCERCA: Record<TipoGeocerca, string> = {
  INTERES: "Zona de interés",
  RESTRICCION: "Zona de restricción",
  PLUSVALIA: "Zona de plusvalía",
};

export const TONO_TIPO_GEOCERCA: Record<TipoGeocerca, TonoChip> = {
  INTERES: "azul",
  RESTRICCION: "rojo",
  PLUSVALIA: "verde",
};

/** Qué dice cada color del análisis de terreno. */
export const ETIQUETA_ANALISIS: Record<Semaforo, string> = {
  VERDE: "Apto",
  AMARILLO: "Por revisar",
  ROJO: "No apto",
};

/** Un criterio de ejemplo: el color que asigna y la regla, en palabras. */
export interface CriterioDeTerreno {
  semaforo: Semaforo;
  regla: string;
}

/**
 * Criterios de ejemplo de la demo, del más grave al más leve: el primero que se
 * cumple decide el color.
 */
export const CRITERIOS_FINCO: readonly CriterioDeTerreno[] = [
  {
    semaforo: "ROJO",
    regla: "Dentro de una zona de restricción: área protegida, zona federal o de riesgo.",
  },
  {
    semaforo: "AMARILLO",
    regla: "Fuera de toda zona de interés, o sin ubicación conocida para su ciudad.",
  },
  {
    semaforo: "VERDE",
    regla:
      "Dentro de una zona de interés y fuera de toda restricción; la plusvalía suma.",
  },
];

/**
 * Centro aproximado de cada ciudad donde la demo tiene desarrollos, con la
 * clave normalizada para que el acento o las mayúsculas no importen.
 */
const CENTRO_DE_CIUDAD: Readonly<Record<string, Coordenadas>> = {
  monterrey: { lat: 25.6866, lng: -100.3161 },
  "general escobedo": { lat: 25.7933, lng: -100.3226 },
  apodaca: { lat: 25.7818, lng: -100.1886 },
  "san pedro garza garcia": { lat: 25.6573, lng: -100.4022 },
  guadalupe: { lat: 25.6775, lng: -100.2597 },
  saltillo: { lat: 25.4232, lng: -101.0053 },
  guadalajara: { lat: 20.6597, lng: -103.3496 },
  zapopan: { lat: 20.7214, lng: -103.3918 },
  "tlajomulco de zuniga": { lat: 20.4736, lng: -103.444 },
  aguascalientes: { lat: 21.8853, lng: -102.2916 },
};

/**
 * Ubicación del desarrollo, derivada de su ciudad: el centro de la ciudad con un
 * desplazamiento estable por id, para que dos desarrollos de la misma ciudad no
 * se encimen. `undefined` si la ciudad no está en la tabla.
 */
export function ubicacionDeDesarrollo(
  desarrollo: Pick<Desarrollo, "id" | "ciudad">,
): Coordenadas | undefined {
  const centro = CENTRO_DE_CIUDAD[normalizarBusqueda(desarrollo.ciudad)];
  return centro ? coordenadasCercanas(centro, desarrollo.id) : undefined;
}

export interface AnalisisDeTerreno {
  semaforo: Semaforo;
  /** Por qué tiene ese color, de la más grave a la más leve. */
  razones: string[];
  ubicacion?: Coordenadas;
  /** Geocercas que contienen al terreno. */
  zonas: Geocerca[];
}

/**
 * Semáforo del terreno según `CRITERIOS_FINCO`: dentro de una restricción es
 * rojo; fuera de toda zona de interés (o sin ubicación) es amarillo; si no,
 * verde. Las zonas de plusvalía no cambian el color, solo suman su razón.
 */
export function evaluarTerreno(
  desarrollo: Pick<Desarrollo, "id" | "ciudad">,
  geocercas: readonly Geocerca[],
): AnalisisDeTerreno {
  const ubicacion = ubicacionDeDesarrollo(desarrollo);
  if (!ubicacion) {
    return {
      semaforo: "AMARILLO",
      razones: [
        `Sin ubicación conocida para ${desarrollo.ciudad}: no se puede revisar contra las zonas.`,
      ],
      zonas: [],
    };
  }
  const zonas = geocercas.filter((g) => puntoEnPoligono(ubicacion, g.poligono));
  const deTipo = (tipo: TipoGeocerca) => zonas.filter((z) => z.tipo === tipo);
  const restricciones = deTipo("RESTRICCION");
  const intereses = deTipo("INTERES");
  const plusvalias = deTipo("PLUSVALIA");

  const razones = [
    ...restricciones.map((z) => `Dentro de una zona de restricción: ${z.nombre}.`),
    ...(intereses.length === 0
      ? ["Fuera de toda zona de interés."]
      : intereses.map((z) => `Dentro de la zona de interés ${z.nombre}.`)),
    ...plusvalias.map((z) => `En zona de plusvalía: ${z.nombre}.`),
  ];
  const semaforo: Semaforo =
    restricciones.length > 0 ? "ROJO" : intereses.length === 0 ? "AMARILLO" : "VERDE";
  return { semaforo, razones, ubicacion, zonas };
}
