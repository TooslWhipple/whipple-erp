"use client";

import { useMemo } from "react";

import { MODULOS } from "@/modulos/registro";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { decidirAcceso } from "./navegacion";

/**
 * «Esta ruta me deja pasar»: el módulo está activo, su solución prendida y el
 * rol tiene el permiso de la pantalla. Una sola fuente para la bandeja, el
 * cascarón y los enlaces entre módulos.
 */
export function useEsAccesible(): (ruta: string) => boolean {
  const { usuario, rol } = useSesion();
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  return useMemo(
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
}
