"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";

import { MODULOS } from "@/modulos/registro";
import { useStoreHidratado } from "@/nucleo/hidratacion";
import { storeConfiguracion, useConfiguracion } from "@/nucleo/modulos/configuracion";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { variablesDeMarca } from "@/nucleo/tema/color";

const CONSULTA_OSCURO = "(prefers-color-scheme: dark)";

/**
 * Aplica la configuración guardada al documento: clase del tema (con
 * "sistema" resuelto y escuchando el cambio), densidad, tonos de marca,
 * título y logo como icono. Solo actúa con el store hidratado, para no pisar
 * lo que ya puso el script en línea del layout.
 */
export function AplicadorDeMarca() {
  const hidratado = useStoreHidratado(storeConfiguracion);
  const { marca, tonosMarca, tema, densidad } = useConfiguracion();
  const ruta = usePathname();

  useLayoutEffect(() => {
    if (!hidratado) return;
    const raiz = document.documentElement;
    const consulta = window.matchMedia(CONSULTA_OSCURO);
    const aplicarTema = () => {
      raiz.classList.toggle(
        "dark",
        tema === "oscuro" || (tema === "sistema" && consulta.matches),
      );
    };
    aplicarTema();
    if (tema !== "sistema") return;
    consulta.addEventListener("change", aplicarTema);
    return () => consulta.removeEventListener("change", aplicarTema);
  }, [hidratado, tema]);

  useLayoutEffect(() => {
    if (!hidratado) return;
    document.documentElement.setAttribute("data-densidad", densidad);
  }, [hidratado, densidad]);

  useLayoutEffect(() => {
    if (!hidratado) return;
    const estilo = document.documentElement.style;
    for (const [variable, valor] of Object.entries(variablesDeMarca(tonosMarca))) {
      estilo.setProperty(variable, valor);
    }
  }, [hidratado, tonosMarca]);

  useEffect(() => {
    if (!hidratado) return;
    const pantalla = resolverRuta(ruta, MODULOS)?.item.etiqueta;
    document.title = pantalla ? `${pantalla} · ${marca.nombre}` : marca.nombre;
  }, [hidratado, ruta, marca.nombre]);

  useEffect(() => {
    if (!hidratado || !marca.logo) return;
    const icono = document.createElement("link");
    icono.rel = "icon";
    icono.href = marca.logo;
    icono.dataset.marca = "";
    document.head.appendChild(icono);
    return () => icono.remove();
  }, [hidratado, marca.logo]);

  return null;
}
