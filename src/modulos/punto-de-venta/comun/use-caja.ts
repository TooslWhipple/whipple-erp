"use client";

import { useConsulta, useLista } from "@/nucleo/datos/hooks";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repartirTurno, turnoAbiertoDe } from "../dominio/caja";
import type { Caja, SesionDeCaja } from "../dominio/tipos";
import { repoCajas, repoSesiones } from "../datos/repositorios";

/**
 * El turno abierto del usuario y su caja: lo que leen la caja, el mostrador y
 * la venta rápida. Un cajero tiene un solo turno a la vez; si está en otra
 * sucursal, `sesion` queda vacía y sale en `turnoEnOtraSucursal`. Hasta que
 * todo cargó, ninguno.
 */
export function useCaja(): {
  sesion: SesionDeCaja | undefined;
  caja: Caja | undefined;
  turnoEnOtraSucursal: SesionDeCaja | undefined;
  /** Las sesiones de todas las sucursales, para validar una apertura. */
  sesiones: readonly SesionDeCaja[];
  sucursalActivaId: string | null;
  cargando: boolean;
  error: Error | null;
} {
  const { usuario, sucursalActivaId, cargando: cargandoSesion } = useSesion();
  const sesiones = useConsulta([repoSesiones.coleccion, "todas"], () =>
    repoSesiones.listarTodas(),
  );
  const cajas = useLista(repoCajas);
  const cargando = cargandoSesion || sesiones.cargando || cajas.cargando;
  const error = sesiones.error ?? cajas.error;
  const turno =
    cargando || error || !usuario
      ? undefined
      : turnoAbiertoDe(sesiones.datos ?? [], usuario.id);
  const { sesion, turnoEnOtraSucursal } = repartirTurno(turno, sucursalActivaId);
  return {
    sesion,
    caja: sesion ? cajas.datos.find((c) => c.id === sesion.cajaId) : undefined,
    turnoEnOtraSucursal,
    sesiones: sesiones.datos ?? [],
    sucursalActivaId,
    cargando,
    error,
  };
}
