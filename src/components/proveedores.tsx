"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";

import { AplicadorDeMarca } from "@/components/layout/aplicador-de-marca";
import { TooltipProvider } from "@/components/ui/tooltip";
import { configurarContextoDatos, USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { ahora, hoy } from "@/nucleo/fechas";
import { useStoreHidratado } from "@/nucleo/hidratacion";
import { MODULOS } from "@/modulos/registro";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { asegurarHuella, huellaDeDatos } from "@/nucleo/modulos/huella";
import { ejecutarPendientes } from "@/nucleo/programador";
import { storeSesion } from "@/nucleo/sesion/store";
import { useSesion } from "@/nucleo/sesion/use-sesion";

function crearClienteConsultas(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Los datos viven en el navegador: solo cambian por una escritura, que invalida.
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  });
}

/**
 * Conecta la capa de datos con la sesión: usuario y sucursal activa (la
 * derivada). Al cambiar cualquiera de los dos, invalida todas las consultas.
 */
function ConectorSesion() {
  const { usuario, sucursalActivaId, cargando } = useSesion();
  const configuracionHidratada = useStoreHidratado(storeConfiguracion);
  const clienteConsultas = useQueryClient();
  const usuarioId = usuario?.id ?? USUARIO_SISTEMA;
  const hayUsuario = usuario !== undefined;

  useEffect(() => {
    configurarContextoDatos(() => ({
      usuarioId,
      sucursalActivaId,
      hoy: hoy(),
      ahora: ahora(),
    }));
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });
  }, [usuarioId, sucursalActivaId, clienteConsultas]);

  // Declarado después del efecto de arriba: las tareas corren con el contexto ya conectado.
  useEffect(() => {
    if (!configuracionHidratada || cargando || !hayUsuario) {
      return;
    }
    const { modulosActivos, solucionesActivas } = storeConfiguracion.getState();
    void ejecutarPendientes(MODULOS, modulosActivos, solucionesActivas).then(
      (ejecuciones) => {
        if (ejecuciones.length > 0) {
          return clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });
        }
      },
    );
  }, [configuracionHidratada, cargando, hayUsuario, clienteConsultas]);

  return null;
}

/**
 * Descarta los datos guardados si cambió la huella (un módulo o permiso nuevo,
 * o semillas nuevas). Es síncrona y corre en el primer render de `Proveedores`,
 * antes que cualquier hijo: en un efecto, la primera pantalla ya habría leído
 * (y dejado en caché) los datos viejos. En el servidor no hace nada.
 */
function prepararClienteConsultas(): QueryClient {
  if (typeof window !== "undefined") {
    asegurarHuella(window.localStorage, huellaDeDatos(MODULOS));
  }
  return crearClienteConsultas();
}

/**
 * Proveedores de cliente de toda la aplicación: la huella de datos revisada
 * antes del primer render, un solo `QueryClient`, los stores de sesión y
 * configuración rehidratados al montar, y el aplicador de marca, así /entrar,
 * / y /guia-de-diseno también ven la marca y el tema.
 */
export function Proveedores({ children }: { children: React.ReactNode }) {
  const [clienteConsultas] = useState(prepararClienteConsultas);

  useEffect(() => {
    void storeSesion.persist.rehydrate();
    void storeConfiguracion.persist.rehydrate();
  }, []);

  return (
    <QueryClientProvider client={clienteConsultas}>
      <TooltipProvider>
        <ConectorSesion />
        <AplicadorDeMarca />
        {children}
      </TooltipProvider>
    </QueryClientProvider>
  );
}
