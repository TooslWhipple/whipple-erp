"use client";

import { useLista } from "@/nucleo/datos/hooks";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import type { Caja, SesionDeCaja } from "../dominio/tipos";
import { repoCajas, repoSesiones } from "../datos/repositorios";

/**
 * El turno abierto del usuario en la sucursal activa y su caja: lo que leen
 * el mostrador y la venta rápida para vender. Hasta que todo cargó, ninguno.
 */
export function useCaja(): {
  sesion: SesionDeCaja | undefined;
  caja: Caja | undefined;
  sucursalActivaId: string | null;
  cargando: boolean;
  error: Error | null;
} {
  const { usuario, sucursalActivaId, cargando: cargandoSesion } = useSesion();
  const sesiones = useLista(repoSesiones);
  const cajas = useLista(repoCajas);
  const cargando = cargandoSesion || sesiones.cargando || cajas.cargando;
  const error = sesiones.error ?? cajas.error;
  const sesion =
    cargando || error || !usuario
      ? undefined
      : sesiones.datos.find(
          (candidata) =>
            candidata.estado === "ABIERTA" && candidata.cajeroId === usuario.id,
        );
  const caja = sesion
    ? cajas.datos.find((candidata) => candidata.id === sesion.cajaId)
    : undefined;
  return { sesion, caja, sucursalActivaId, cargando, error };
}
