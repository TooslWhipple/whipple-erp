import type { TonoChip } from "@/components/shared";
import { distanciaKm, type Coordenadas, type PuntoMapa } from "@/nucleo/geo";

import { sumarMinutos } from "./horario";
import type { EstadoParada, HoraDelDia, ParadaDeRuta, RutaDeReparto } from "./tipos";

/* Orden, kilómetros, horarios y avance de una ruta (decisiones 4, 5, 6 y 12). */

/** La calle es más larga que la línea recta: «distancias aproximadas». */
export const FACTOR_DE_RUTA = 1.3;
/** Velocidad promedio en ciudad, de las filas de la ruta del día (5.5 km en 12 min). */
export const VELOCIDAD_PROMEDIO_KMH = 28;
/** Minutos de atención en cada parada. */
export const MINUTOS_POR_PARADA = 15;
/** Avance desde el que una ruta va en verde. */
export const UMBRAL_AVANCE_VERDE = 0.65;
/** Avance desde el que una ruta va en ámbar (por debajo, en rojo). */
export const UMBRAL_AVANCE_AMBAR = 0.4;

/** Nombre del cliente de una parada; su id si el catálogo no lo trae. */
export function nombreDeParada(
  parada: Pick<ParadaDeRuta, "clienteId">,
  nombresDeClientes: ReadonlyMap<string, string>,
): string {
  return nombresDeClientes.get(parada.clienteId) ?? parada.clienteId;
}

/** Redondea a un decimal: los km y litros que se muestran y se suman. */
export const unDecimal = (n: number) => Math.round(n * 10) / 10;

/** Minutos de traslado de unos kilómetros a la velocidad promedio. */
export function minutosDeTraslado(km: number): number {
  return Math.round((km / VELOCIDAD_PROMEDIO_KMH) * 60);
}

/**
 * Orden por cercanía: parte de la base y va siempre a la parada más cercana
 * que falte (vecino más cercano; no es el óptimo exacto). Desempata por id y
 * no muta la entrada.
 */
export function ordenarParadas<T extends PuntoMapa>(
  base: Coordenadas,
  puntos: readonly T[],
): T[] {
  const faltan = [...puntos].sort((a, b) => a.id.localeCompare(b.id));
  const orden: T[] = [];
  let actual = base;
  while (faltan.length > 0) {
    let mejor = 0;
    let mejorKm = distanciaKm(actual, faltan[0].coordenadas);
    for (let i = 1; i < faltan.length; i++) {
      const km = distanciaKm(actual, faltan[i].coordenadas);
      if (km < mejorKm) {
        mejor = i;
        mejorKm = km;
      }
    }
    const [siguiente] = faltan.splice(mejor, 1);
    orden.push(siguiente);
    actual = siguiente.coordenadas;
  }
  return orden;
}

/** Un tramo de la ruta; `null` en `desde` o `hasta` es la base. */
export interface TramoDeRuta {
  desde: string | null;
  hasta: string | null;
  /** Con el factor de ruta, a un decimal. */
  km: number;
  minutos: number;
}

/** Los tramos de la base a cada punto en orden y de regreso a la base. Sin puntos, ninguno. */
export function tramosDeRuta(
  base: Coordenadas,
  puntos: readonly PuntoMapa[],
): TramoDeRuta[] {
  if (puntos.length === 0) return [];
  const paradas = [...puntos.map((p) => ({ id: p.id, c: p.coordenadas })), null];
  let previo: { id: string | null; c: Coordenadas } = { id: null, c: base };
  return paradas.map((parada) => {
    const destino = parada ?? { id: null, c: base };
    const km = unDecimal(distanciaKm(previo.c, destino.c) * FACTOR_DE_RUTA);
    const tramo: TramoDeRuta = {
      desde: previo.id,
      hasta: destino.id,
      km,
      minutos: minutosDeTraslado(km),
    };
    previo = destino;
    return tramo;
  });
}

/** Km de toda la ruta: ida, entre paradas y regreso a la base. */
export function kmDeRuta(base: Coordenadas, puntos: readonly PuntoMapa[]): number {
  return unDecimal(tramosDeRuta(base, puntos).reduce((s, t) => s + t.km, 0));
}

/**
 * Km ya recorridos: los tramos hasta la última parada resuelta (en el orden de
 * la ruta). Sin ninguna resuelta, cero. Junto con lo que falta suma `kmDeRuta`.
 */
export function kmRecorridos(
  base: Coordenadas,
  puntos: readonly PuntoMapa[],
  resueltas: ReadonlySet<string>,
): number {
  let ultima = -1;
  puntos.forEach((p, i) => {
    if (resueltas.has(p.id)) ultima = i;
  });
  return unDecimal(
    tramosDeRuta(base, puntos)
      .slice(0, ultima + 1)
      .reduce((s, t) => s + t.km, 0),
  );
}

/** Llegada planeada a cada punto: la salida más el traslado y la atención de cada parada anterior. */
export function horariosDeRuta(
  salida: HoraDelDia,
  base: Coordenadas,
  puntos: readonly PuntoMapa[],
): HoraDelDia[] {
  const tramos = tramosDeRuta(base, puntos);
  const llegadas: HoraDelDia[] = [];
  let reloj = salida;
  puntos.forEach((_, i) => {
    reloj = sumarMinutos(reloj, tramos[i].minutos + (i === 0 ? 0 : MINUTOS_POR_PARADA));
    llegadas.push(reloj);
  });
  return llegadas;
}

const RESUELTA_EN_REPARTO: readonly EstadoParada[] = ["ENTREGADA", "NO_ENTREGADA"];

export interface AvanceDeRuta {
  hechas: number;
  total: number;
  /** De 0 a 1; cero sin paradas. */
  fraccion: number;
}

/**
 * Visitas: visitas hechas entre visitas planeadas. Reparto: paradas entregadas
 * o no entregadas entre paradas.
 */
export function avanceDeRuta(
  ruta: Pick<RutaDeReparto, "tipo" | "paradas">,
): AvanceDeRuta {
  const total = ruta.paradas.length;
  const hechas = ruta.paradas.filter((p) =>
    ruta.tipo === "VISITAS"
      ? p.estado === "VISITADA"
      : RESUELTA_EN_REPARTO.includes(p.estado),
  ).length;
  return { hechas, total, fraccion: total === 0 ? 0 : hechas / total };
}

/** Verde desde 65 %, ámbar desde 40 % y rojo por debajo; sin señal, rojo siempre. */
export function semaforoDeAvance(
  ruta: Pick<RutaDeReparto, "tipo" | "paradas" | "sinSenal">,
): TonoChip {
  if (ruta.sinSenal) return "rojo";
  const { fraccion } = avanceDeRuta(ruta);
  if (fraccion >= UMBRAL_AVANCE_VERDE) return "verde";
  if (fraccion >= UMBRAL_AVANCE_AMBAR) return "ambar";
  return "rojo";
}
