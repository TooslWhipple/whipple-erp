import { COORDENADAS_SUCURSAL } from "@/modulos/mapas";
import { coordenadasCercanas, type Coordenadas, type PuntoMapa } from "@/nucleo/geo";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { paradaResuelta } from "../dominio/monitor";
import { horariosDeRuta, kmDeRuta, kmRecorridos } from "../dominio/rutas";
import type { HoraDelDia, RutaDeReparto } from "../dominio/tipos";

/*
 * Ubicación de demostración en una sola fuente (decisión 7): la dirección real
 * del cliente no existe; su punto se deriva de la ubicación de la sucursal.
 */

/**
 * Ubicación de la sucursal, o `null` si no tiene (una sucursal dada de alta
 * en la demostración): para decidir en pantalla sin lanzar.
 */
export function ubicacionDeSucursalSiExiste(sucursalId: string): Coordenadas | null {
  return COORDENADAS_SUCURSAL[sucursalId] ?? null;
}

/** Ubicación de la sucursal: la base de sus rutas. Sin ella no se programan rutas. */
export function ubicacionDeSucursal(sucursalId: string): Coordenadas {
  const ubicacion = ubicacionDeSucursalSiExiste(sucursalId);
  if (!ubicacion) {
    throw new ErrorDeNegocio("La sucursal no tiene ubicación en el mapa.");
  }
  return ubicacion;
}

/** Punto determinista del cliente cerca de su sucursal (entre 0.012 y 0.07 grados). */
export function coordenadasDeCliente(clienteId: string, sucursalId: string): Coordenadas {
  return coordenadasCercanas(ubicacionDeSucursal(sucursalId), clienteId);
}

type GeometriaDeRuta = Pick<RutaDeReparto, "sucursalId" | "paradas">;

/** Las paradas de la ruta como puntos del mapa, con la ubicación de cada cliente. */
export function puntosDeRuta(ruta: GeometriaDeRuta): PuntoMapa[] {
  return ruta.paradas.map((p) => ({
    id: p.id,
    coordenadas: coordenadasDeCliente(p.clienteId, ruta.sucursalId),
  }));
}

/** Km planeados de toda la ruta, desde su sucursal y de regreso. */
export function kmPlaneadosDe(ruta: GeometriaDeRuta): number {
  return kmDeRuta(ubicacionDeSucursal(ruta.sucursalId), puntosDeRuta(ruta));
}

/** Km ya recorridos: hasta la última parada resuelta. */
export function kmRecorridosDe(ruta: GeometriaDeRuta): number {
  const resueltas = new Set(ruta.paradas.filter(paradaResuelta).map((p) => p.id));
  return kmRecorridos(
    ubicacionDeSucursal(ruta.sucursalId),
    puntosDeRuta(ruta),
    resueltas,
  );
}

/** Llegada planeada a cada parada, en su orden. */
export function llegadasPlaneadasDe(
  ruta: GeometriaDeRuta & Pick<RutaDeReparto, "salida">,
): HoraDelDia[] {
  return horariosDeRuta(
    ruta.salida,
    ubicacionDeSucursal(ruta.sucursalId),
    puntosDeRuta(ruta),
  );
}
