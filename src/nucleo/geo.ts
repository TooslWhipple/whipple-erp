import { semillaDeTexto } from "./prng";

/** Posición geográfica en grados decimales. */
export interface Coordenadas {
  lat: number;
  lng: number;
}

/** Cualquier cosa que se pinta en un mapa: un id estable y su posición. */
export interface PuntoMapa {
  id: string;
  coordenadas: Coordenadas;
}

/** Puntos cercanos agrupados; con un solo punto es el punto original. */
export interface GrupoMapa<T extends PuntoMapa> {
  /** Estable entre zooms para el mismo punto líder. */
  id: string;
  centro: Coordenadas;
  puntos: T[];
}

/** Radio de agrupación en píxeles de pantalla. */
const RADIO_PX = 48;
/** Píxeles que mide el mundo entero (360°) al zoom 0 en teselas de 256 px. */
const PX_MUNDO_ZOOM_0 = 256;

/** Grados que cubre el radio de agrupación al zoom dado. */
export function radioAgrupacionGrados(zoom: number): number {
  return (RADIO_PX * 360) / (PX_MUNDO_ZOOM_0 * 2 ** zoom);
}

function distancia(a: Coordenadas, b: Coordenadas): number {
  return Math.hypot(a.lat - b.lat, a.lng - b.lng);
}

function promedio<T extends PuntoMapa>(puntos: readonly T[]): Coordenadas {
  return {
    lat: puntos.reduce((s, p) => s + p.coordenadas.lat, 0) / puntos.length,
    lng: puntos.reduce((s, p) => s + p.coordenadas.lng, 0) / puntos.length,
  };
}

/**
 * Agrupa los puntos que quedan dentro del radio de agrupación al zoom dado.
 * Es determinista (recorre los puntos por id) y no depende de librerías de
 * mapa: al acercar, los grupos se separan hasta quedar un pin por punto.
 */
export function agruparPuntos<T extends PuntoMapa>(
  puntos: readonly T[],
  zoom: number,
): GrupoMapa<T>[] {
  const radio = radioAgrupacionGrados(zoom);
  const ordenados = [...puntos].sort((a, b) => a.id.localeCompare(b.id));
  const grupos: GrupoMapa<T>[] = [];
  for (const punto of ordenados) {
    const destino = grupos.find((g) => distancia(g.centro, punto.coordenadas) <= radio);
    if (!destino) {
      grupos.push({ id: punto.id, centro: { ...punto.coordenadas }, puntos: [punto] });
      continue;
    }
    destino.puntos.push(punto);
    destino.centro = promedio(destino.puntos);
  }
  return grupos;
}

const RADIO_MIN = 0.012;
const RADIO_MAX = 0.07;

const redondear = (n: number) => Math.round(n * 1e5) / 1e5;

/**
 * Coordenadas ficticias cerca de `base`: un desplazamiento estable de entre
 * 0.012 y 0.07 grados, derivado solo de la semilla (no consume ningún PRNG).
 */
export function coordenadasCercanas(base: Coordenadas, semilla: string): Coordenadas {
  const h = semillaDeTexto(semilla);
  const angulo = ((h & 0xffff) / 0x10000) * 2 * Math.PI;
  const radio = RADIO_MIN + (((h >>> 16) & 0xffff) / 0x10000) * (RADIO_MAX - RADIO_MIN);
  return {
    lat: redondear(base.lat + Math.sin(angulo) * radio),
    lng: redondear(base.lng + Math.cos(angulo) * radio),
  };
}

/** Esquinas suroeste y noreste que encierran todos los puntos; `null` sin puntos. */
export function limitesDe(
  puntos: readonly PuntoMapa[],
): [Coordenadas, Coordenadas] | null {
  if (puntos.length === 0) return null;
  const lats = puntos.map((p) => p.coordenadas.lat);
  const lngs = puntos.map((p) => p.coordenadas.lng);
  return [
    { lat: Math.min(...lats), lng: Math.min(...lngs) },
    { lat: Math.max(...lats), lng: Math.max(...lngs) },
  ];
}
