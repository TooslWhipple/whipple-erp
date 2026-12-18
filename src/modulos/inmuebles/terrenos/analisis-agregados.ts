import type { PinMapa, PoligonoMapa } from "@/components/shared";

import {
  TONO_TIPO_GEOCERCA,
  evaluarTerreno,
  type AnalisisDeTerreno,
} from "./dominio/criterios";
import { TONO_SEMAFORO } from "./dominio/desarrollos";
import type { Desarrollo, Geocerca, Semaforo } from "./dominio/tipos";

/** Un desarrollo con su análisis contra las geocercas. */
export interface FilaAnalisisTerreno {
  desarrollo: Desarrollo;
  analisis: AnalisisDeTerreno;
}

const GRAVEDAD: Record<Semaforo, number> = { ROJO: 0, AMARILLO: 1, VERDE: 2 };

/** Cada desarrollo evaluado, del más grave al más leve y, dentro, por nombre. */
export function filasAnalisisTerreno(
  desarrollos: readonly Desarrollo[],
  geocercas: readonly Geocerca[],
): FilaAnalisisTerreno[] {
  return desarrollos
    .map((desarrollo) => ({
      desarrollo,
      analisis: evaluarTerreno(desarrollo, geocercas),
    }))
    .sort(
      (a, b) =>
        GRAVEDAD[a.analisis.semaforo] - GRAVEDAD[b.analisis.semaforo] ||
        a.desarrollo.nombre.localeCompare(b.desarrollo.nombre),
    );
}

/** Cuántos desarrollos hay de cada color. */
export function conteoPorSemaforo(
  filas: readonly FilaAnalisisTerreno[],
): Record<Semaforo, number> {
  const conteo: Record<Semaforo, number> = { VERDE: 0, AMARILLO: 0, ROJO: 0 };
  for (const fila of filas) conteo[fila.analisis.semaforo] += 1;
  return conteo;
}

/** Un pin por desarrollo con ubicación, en el color de su análisis. */
export function pinesDeTerrenos(filas: readonly FilaAnalisisTerreno[]): PinMapa[] {
  return filas.flatMap(({ desarrollo, analisis }) =>
    analisis.ubicacion
      ? [
          {
            id: desarrollo.id,
            coordenadas: analisis.ubicacion,
            etiqueta: desarrollo.nombre,
            tono: TONO_SEMAFORO[analisis.semaforo],
          },
        ]
      : [],
  );
}

/** Una zona del mapa por geocerca, en el tono de su tipo. */
export function poligonosDeGeocercas(geocercas: readonly Geocerca[]): PoligonoMapa[] {
  return geocercas.map((g) => ({
    id: g.id,
    anillo: g.poligono,
    tono: TONO_TIPO_GEOCERCA[g.tipo],
    etiqueta: g.nombre,
  }));
}
