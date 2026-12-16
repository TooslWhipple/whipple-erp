"use client";

import { useMemo } from "react";

import { MODULOS } from "@/modulos/registro";
import {
  alertasAccesibles,
  alertasVisibles,
  contarPendientes,
  repoReglasApagadas,
  reunirAlertas,
  type ReglaApagada,
} from "@/nucleo/alertas";
import type { Alerta } from "@/nucleo/alertas/tipos";
import { repoAutorizaciones, type Autorizacion } from "@/nucleo/autorizaciones";
import { useConsulta, useLista } from "@/nucleo/datos/hooks";
import { useConfiguracion, useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { decidirAcceso } from "./navegacion";

export interface EstadoBandeja {
  /** Alertas que ve quien está en sesión: con su permiso, en su sucursal, de reglas prendidas y con ruta accesible. */
  alertas: Alerta[];
  /** Autorizaciones de la sucursal activa; vacío mientras la solución `autorizaciones` no esté prendida. */
  autorizaciones: Autorizacion[];
  /** Si la solución de autorizaciones está prendida. */
  conAutorizaciones: boolean;
  reglasApagadas: ReglaApagada[];
  /** El número del menú de la bandeja. */
  contador: number;
  esAccesible: (ruta: string) => boolean;
  cargando: boolean;
  error: Error | null;
}

/**
 * Lo que comparten Mi bandeja, Alertas y el cascarón: las mismas consultas y el
 * mismo predicado de ruta accesible, para que el número del menú y el de las
 * pantallas coincidan. Con `habilitada` en falso (la solución de alertas está
 * apagada) no se calcula ninguna alerta.
 */
export function useBandeja(habilitada = true): EstadoBandeja {
  const { usuario, rol, sucursalActivaId } = useSesion();
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  const conAutorizaciones = useSolucionActiva("autorizaciones");

  const reunidas = useConsulta(
    ["alertas", habilitada, modulosActivos, solucionesActivas],
    () => (habilitada ? reunirAlertas(MODULOS, modulosActivos) : Promise.resolve([])),
  );
  const autorizaciones = useLista(repoAutorizaciones);
  const apagadas = useLista(repoReglasApagadas);

  const esAccesible = useMemo(
    () => (ruta: string) =>
      decidirAcceso(
        ruta,
        { usuario, rol },
        modulosActivos,
        solucionesActivas,
        MODULOS,
      ) === "PASAR",
    [usuario, rol, modulosActivos, solucionesActivas],
  );

  const visibles = useMemo(
    () =>
      rol
        ? alertasVisibles(
            reunidas.datos ?? [],
            rol,
            sucursalActivaId,
            apagadas.datos.map((fila) => fila.regla),
          )
        : [],
    [reunidas.datos, rol, sucursalActivaId, apagadas.datos],
  );
  const alertas = useMemo(
    () => alertasAccesibles(visibles, esAccesible),
    [visibles, esAccesible],
  );
  const aplicables = useMemo(
    () => (conAutorizaciones ? autorizaciones.datos : []),
    [conAutorizaciones, autorizaciones.datos],
  );
  const contador = usuario
    ? contarPendientes({
        autorizaciones: aplicables,
        alertas: visibles,
        usuarioId: usuario.id,
        rol,
        esAccesible,
      })
    : 0;

  return {
    alertas,
    autorizaciones: aplicables,
    conAutorizaciones,
    reglasApagadas: apagadas.datos,
    contador,
    esAccesible,
    cargando: reunidas.cargando || autorizaciones.cargando || apagadas.cargando,
    error: reunidas.error ?? autorizaciones.error ?? apagadas.error,
  };
}
