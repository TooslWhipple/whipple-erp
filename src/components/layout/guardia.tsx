"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { MODULOS } from "@/modulos/registro";
import { useStoreHidratado } from "@/nucleo/hidratacion";
import { storeConfiguracion, useConfiguracion } from "@/nucleo/modulos/configuracion";
import { storeSesion } from "@/nucleo/sesion/store";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { Cascaron } from "./cascaron";
import { decidirAcceso } from "./navegacion";
import { PantallaNoDisponible } from "./pantalla-no-disponible";

/** Fondo neutro mientras se leen la sesión y la configuración: no parpadea ni hidrata a medias. */
function Espera() {
  return <div aria-busy className="h-dvh bg-fondo" />;
}

/**
 * Guardia central del ERP: decide con los stores hidratados y la sesión
 * cargada. Sin sesión (o con un usuario borrado o inactivo) cierra y lleva a
 * /entrar; un módulo apagado o sin permiso se pinta dentro del cascarón.
 */
export function Guardia({ children }: { children: ReactNode }) {
  const router = useRouter();
  const ruta = usePathname();
  const sesionHidratada = useStoreHidratado(storeSesion);
  const configuracionHidratada = useStoreHidratado(storeConfiguracion);
  const { usuario, rol, cargando, cerrar } = useSesion();
  const { modulosActivos } = useConfiguracion();

  const listo = sesionHidratada && configuracionHidratada && !cargando;
  const decision = listo
    ? decidirAcceso(ruta, { usuario, rol }, modulosActivos, MODULOS)
    : null;

  useEffect(() => {
    if (decision !== "ENTRAR") return;
    if (storeSesion.getState().usuarioId !== null) {
      cerrar();
    }
    router.replace("/entrar");
  }, [decision, cerrar, router]);

  if (decision === null || decision === "ENTRAR") {
    return <Espera />;
  }
  return (
    <Cascaron>
      {decision === "NO_DISPONIBLE" ? (
        <PantallaNoDisponible motivo="apagado" />
      ) : decision === "SIN_PERMISO" ? (
        <PantallaNoDisponible motivo="sin-permiso" />
      ) : (
        children
      )}
    </Cascaron>
  );
}
