"use client";

import { useState } from "react";

import { useSesion } from "./use-sesion";

/** Lo que el usuario eligió en una pantalla y la sucursal en que lo eligió. */
export interface EleccionEnSucursal<T> {
  sucursalId: string | null;
  valor: T;
}

/** Lo elegido, si se eligió en la sucursal activa; si no, el valor inicial. */
export function eleccionVigente<T>(
  eleccion: EleccionEnSucursal<T>,
  sucursalActivaId: string | null,
  inicial: T,
): T {
  return eleccion.sucursalId === sucursalActivaId ? eleccion.valor : inicial;
}

/** La zona elegida, si sigue entre las zonas a la vista; si no, «todas» (`undefined`). */
export function zonaVigente(
  zona: string | undefined,
  zonas: readonly string[],
): string | undefined {
  return zona !== undefined && zonas.includes(zona) ? zona : undefined;
}

/**
 * Un filtro que vale solo en la sucursal en que se eligió: al cambiar la
 * sucursal activa vuelve a `inicial`, sin efectos ni estado que resincronizar.
 */
export function usePorSucursal<T>(inicial: T): readonly [T, (valor: T) => void] {
  const { sucursalActivaId } = useSesion();
  const [eleccion, setEleccion] = useState<EleccionEnSucursal<T>>({
    sucursalId: sucursalActivaId,
    valor: inicial,
  });
  const elegir = (valor: T) => setEleccion({ sucursalId: sucursalActivaId, valor });
  return [eleccionVigente(eleccion, sucursalActivaId, inicial), elegir];
}

/**
 * La zona elegida en una pantalla (`undefined` es «todas»): se olvida al
 * cambiar de sucursal y cuando deja de estar entre `zonas`.
 */
export function useZonaPorSucursal(
  zonas: readonly string[],
): readonly [string | undefined, (zona: string | undefined) => void] {
  const [zona, setZona] = usePorSucursal<string | undefined>(undefined);
  return [zonaVigente(zona, zonas), setZona];
}
