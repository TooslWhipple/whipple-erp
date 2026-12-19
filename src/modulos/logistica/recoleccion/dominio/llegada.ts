import type { Coordenadas, PuntoMapa } from "@/nucleo/geo";

import { horariosDeRuta, ordenarParadas } from "../../dominio/rutas";
import type { HoraDelDia, RutaDeReparto } from "../../dominio/tipos";
import type { ServicioDeRecoleccion } from "./tipos";

/*
 * Llegada estimada de cada servicio en su ruta (decisión 9). Junto con
 * `datos/rutas.ts`, es el único archivo del hijo que toca los símbolos del 11:
 * la velocidad, la atención por parada y el factor de ruta son los suyos, y
 * aquí no se declara ninguna constante propia. Solo cuentan los servicios de
 * recolección de la ruta: las entregas del 11 no se mezclan.
 */

export interface LlegadaEstimada {
  /** 1..N en la ruta, por cercanía desde la base. */
  orden: number;
  hora: HoraDelDia;
}

/**
 * Por id de servicio, su orden y su hora «HH:MM» en la ruta: los servicios de
 * esa ruta que no están cancelados, ordenados con `ordenarParadas` desde la
 * base y con las horas de `horariosDeRuta` a partir de la salida de la ruta.
 */
export function llegadasDeRuta(
  servicios: readonly ServicioDeRecoleccion[],
  ruta: Pick<RutaDeReparto, "id" | "salida">,
  base: Coordenadas,
  coordenadasDe: (servicio: ServicioDeRecoleccion) => Coordenadas,
): Map<string, LlegadaEstimada> {
  const puntos: PuntoMapa[] = servicios
    .filter((s) => s.rutaId === ruta.id && s.estado !== "CANCELADO")
    .map((s) => ({ id: s.id, coordenadas: coordenadasDe(s) }));
  const ordenados = ordenarParadas(base, puntos);
  const horas = horariosDeRuta(ruta.salida, base, ordenados);
  return new Map(ordenados.map((p, i) => [p.id, { orden: i + 1, hora: horas[i] }]));
}
