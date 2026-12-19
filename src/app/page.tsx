"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { rutaDeEntrada } from "@/components/layout/navegacion";
import { MODULOS } from "@/modulos/registro";
import { useStoreHidratado } from "@/nucleo/hidratacion";
import { storeConfiguracion, useConfiguracion } from "@/nucleo/modulos/configuracion";
import { storeSesion } from "@/nucleo/sesion/store";
import { useSesion } from "@/nucleo/sesion/use-sesion";

/** Raíz: lleva a la pantalla de inicio del rol de la sesión, o a /entrar. */
export default function Inicio() {
  const router = useRouter();
  const sesionHidratada = useStoreHidratado(storeSesion);
  const configuracionHidratada = useStoreHidratado(storeConfiguracion);
  const { usuario, rol, cargando } = useSesion();
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  const listo = sesionHidratada && configuracionHidratada && !cargando;

  useEffect(() => {
    if (!listo) return;
    const destino =
      usuario?.activo && rol
        ? rutaDeEntrada(rol, modulosActivos, solucionesActivas, MODULOS)
        : undefined;
    router.replace(destino ?? "/entrar");
  }, [listo, usuario, rol, modulosActivos, solucionesActivas, router]);

  return <div aria-busy className="h-dvh bg-fondo" />;
}
