"use client";

import { useMemo } from "react";

import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { useConsulta, useLista } from "@/nucleo/datos/hooks";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { FechaISO } from "@/nucleo/tipos";

import { cargarColecciones } from "./cargar-datos";
import type { DatosReporte, DefinicionReporte } from "./tipos";

/**
 * Datos de un reporte: los nombres (clientes, proveedores, usuarios) con
 * `useLista` y las colecciones que declara con una sola `useConsulta`, cuya
 * clave lleva el reporte y la sucursal activa.
 */
export function useDatosReporte(
  reporte: DefinicionReporte,
  sucursalActivaId: string | null,
  hoy: FechaISO,
): { datos: DatosReporte | undefined; cargando: boolean; error: Error | null } {
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const usuarios = useLista(repoUsuarios);
  const colecciones = useConsulta(["reporte", reporte.id, sucursalActivaId], () =>
    cargarColecciones(reporte.necesita),
  );
  const consultas = [clientes, proveedores, usuarios, colecciones];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const listo = !cargando && error === null;
  const datos = useMemo(
    (): DatosReporte | undefined =>
      listo && colecciones.datos !== undefined
        ? {
            ...colecciones.datos,
            clientes: clientes.datos,
            proveedores: proveedores.datos,
            usuarios: usuarios.datos,
            hoy,
          }
        : undefined,
    [listo, colecciones.datos, clientes.datos, proveedores.datos, usuarios.datos, hoy],
  );
  return { datos, cargando, error };
}
