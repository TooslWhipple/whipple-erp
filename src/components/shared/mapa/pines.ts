import {
  agruparPuntos,
  type Coordenadas,
  type GrupoMapa,
  type PuntoMapa,
} from "@/nucleo/geo";

import type { TonoChip } from "../status-chip";

/** Un punto que pinta `<Mapa>`: su posición, cómo se ve y qué dice. */
export interface PinMapa extends PuntoMapa {
  /** Nombre accesible y texto al pasar el puntero. */
  etiqueta: string;
  tono: TonoChip;
  /** Texto corto dentro del pin (un porcentaje, una clave). */
  valor?: string;
  tamano?: "sm" | "md" | "lg";
  forma?: "circulo" | "rombo";
}

/** Una línea que une puntos del mapa (una ruta), en el tono de su estado. */
export interface TrayectoMapa {
  id: string;
  /** Nombre accesible del trayecto. */
  etiqueta: string;
  /** En el orden en que se recorren. */
  puntos: Coordenadas[];
  tono: TonoChip;
  /** Trazo discontinuo, para distinguir un tipo de ruta de otro. */
  punteado?: boolean;
  /** Más grueso que los demás: la ruta elegida. */
  resaltado?: boolean;
}

/**
 * Una zona del mapa (una geocerca): su contorno y el tono de lo que significa.
 * Se pinta debajo de los pines y no recibe clics.
 */
export interface PoligonoMapa {
  id: string;
  /** Vértices del contorno, abierto o cerrado. */
  anillo: readonly Coordenadas[];
  tono: TonoChip;
  /** Nombre accesible y texto al pasar el puntero. */
  etiqueta: string;
}

/** Clase de color de trazo de cada tono (líneas del mapa); `FONDO_TONO` da el de fondo. */
export const TRAZO_TONO: Record<TonoChip, string> = {
  verde: "stroke-exito",
  ambar: "stroke-atencion",
  rojo: "stroke-peligro",
  azul: "stroke-informacion",
  morado: "stroke-nuevo",
  neutro: "stroke-neutro",
};

/** Clase de color de relleno de cada tono (zonas del mapa); se pinta translúcido. */
export const RELLENO_TONO: Record<TonoChip, string> = {
  verde: "fill-exito",
  ambar: "fill-atencion",
  rojo: "fill-peligro",
  azul: "fill-informacion",
  morado: "fill-nuevo",
  neutro: "fill-neutro",
};

/** Patrón del trazo de un trayecto: discontinuo si es punteado, continuo si no. */
export function dashArrayDe(punteado: boolean | undefined): string | undefined {
  return punteado ? "6 8" : undefined;
}

/** Orden de gravedad de los tonos, del más grave al más leve: un grupo toma el primero que contenga. */
export const ORDEN_GRAVEDAD_TONOS: readonly TonoChip[] = [
  "morado",
  "rojo",
  "ambar",
  "azul",
  "verde",
  "neutro",
];

/** El tono más grave de la lista según `ORDEN_GRAVEDAD_TONOS`; sin tonos, neutro. */
export function tonoMasGrave(tonos: readonly TonoChip[]): TonoChip {
  return ORDEN_GRAVEDAD_TONOS.find((tono) => tonos.includes(tono)) ?? "neutro";
}

/** Lo que el mapa dibuja en una posición: un pin suelto o un grupo de pines. */
export interface ContenidoPin {
  /** Estable mientras el grupo conserve su punto líder y su cantidad. */
  id: string;
  esGrupo: boolean;
  forma: "circulo" | "rombo";
  tamano: "sm" | "md" | "lg";
  tono: TonoChip;
  /** Texto dentro del pin: el `valor` de un pin suelto o la cantidad de un grupo. */
  texto: string;
  titulo: string;
  seleccionado: boolean;
  centro: Coordenadas;
  /** Posiciones que abarca; el clic en un grupo acerca el mapa a ellas. */
  puntos: Coordenadas[];
  /** Id del pin suelto; un grupo no tiene. */
  pinId?: string;
}

/** Contenido de un grupo de `agruparPuntos`: si tiene un solo pin, es ese pin tal cual. */
export function contenidoDePin(
  grupo: GrupoMapa<PinMapa>,
  seleccionadoId?: string | null,
): ContenidoPin {
  if (grupo.puntos.length === 1) {
    const pin = grupo.puntos[0];
    return {
      id: pin.id,
      esGrupo: false,
      forma: pin.forma ?? "circulo",
      tamano: pin.tamano ?? "md",
      tono: pin.tono,
      texto: pin.valor ?? "",
      titulo: pin.etiqueta,
      seleccionado: pin.id === seleccionadoId,
      centro: pin.coordenadas,
      puntos: [pin.coordenadas],
      pinId: pin.id,
    };
  }
  const cantidad = grupo.puntos.length;
  return {
    id: `${grupo.id}+${cantidad}`,
    esGrupo: true,
    forma: "circulo",
    tamano: "lg",
    tono: tonoMasGrave(grupo.puntos.map((p) => p.tono)),
    texto: String(cantidad),
    titulo: `${cantidad} puntos agrupados`,
    seleccionado: grupo.puntos.some((p) => p.id === seleccionadoId),
    centro: grupo.centro,
    puntos: grupo.puntos.map((p) => p.coordenadas),
  };
}

/**
 * Lo que el mapa pinta al zoom dado: agrupa los pines cercanos y arma el
 * contenido de cada posición. Con `agrupar` en falso (zoom máximo), cada pin
 * va suelto aunque se encime con otro.
 */
export function armarPines(
  pines: readonly PinMapa[],
  zoom: number,
  seleccionadoId?: string | null,
  agrupar = true,
): ContenidoPin[] {
  const grupos: GrupoMapa<PinMapa>[] = agrupar
    ? agruparPuntos(pines, zoom)
    : pines.map((pin) => ({ id: pin.id, centro: pin.coordenadas, puntos: [pin] }));
  return grupos.map((grupo) => contenidoDePin(grupo, seleccionadoId));
}
