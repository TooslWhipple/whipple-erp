"use client";

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ErrorDeNegocio, type Entidad } from "../tipos";
import type { Repositorio } from "./repositorio";

/** Raíz común de las claves de datos: invalidarla refresca todas las pantallas. */
export const RAIZ_CONSULTAS = "datos";

const SIN_FILAS: never[] = [];

export function useLista<T extends Entidad>(
  repo: Repositorio<T>,
): { datos: T[]; cargando: boolean; error: Error | null } {
  const consulta = useQuery({
    queryKey: [RAIZ_CONSULTAS, repo.coleccion, "lista"],
    queryFn: () => repo.listar(),
  });
  return {
    datos: consulta.data ?? SIN_FILAS,
    cargando: consulta.isPending,
    error: consulta.error,
  };
}

export function useElemento<T extends Entidad>(
  repo: Repositorio<T>,
  id: string | undefined,
): { dato: T | undefined; cargando: boolean; error: Error | null } {
  const consulta = useQuery({
    queryKey: [RAIZ_CONSULTAS, repo.coleccion, "elemento", id],
    queryFn: async () => (id === undefined ? null : ((await repo.obtener(id)) ?? null)),
    enabled: id !== undefined,
  });
  return {
    dato: consulta.data ?? undefined,
    cargando: id !== undefined && consulta.isPending,
    error: consulta.error,
  };
}

export function useConsulta<T>(
  clave: readonly unknown[],
  consulta: () => Promise<T>,
): { datos: T | undefined; cargando: boolean; error: Error | null } {
  const resultado = useQuery({
    queryKey: [RAIZ_CONSULTAS, ...clave],
    queryFn: consulta,
  });
  return {
    datos: resultado.data,
    cargando: resultado.isPending,
    error: resultado.error,
  };
}

type ResultadoMutacion<TSalida> =
  { ok: true; salida: TSalida } | { ok: false; error: ErrorDeNegocio };

/**
 * Escritura desde un componente. Al terminar invalida todas las consultas de
 * datos y avisa. Un `ErrorDeNegocio` se muestra y se resuelve como
 * `{ ok: false }`; cualquier otro error se relanza.
 */
export function useMutacion<TEntrada, TSalida>(opciones: {
  ejecutar: (entrada: TEntrada) => Promise<TSalida>;
  exito?: string | ((salida: TSalida) => string);
}): {
  ejecutar: (entrada: TEntrada) => Promise<ResultadoMutacion<TSalida>>;
  pendiente: boolean;
} {
  const clienteConsultas = useQueryClient();
  const { mutateAsync, isPending } = useMutation({ mutationFn: opciones.ejecutar });
  const { exito } = opciones;

  const ejecutar = useCallback(
    async (entrada: TEntrada): Promise<ResultadoMutacion<TSalida>> => {
      try {
        const salida = await mutateAsync(entrada);
        if (exito !== undefined) {
          toast.success(typeof exito === "string" ? exito : exito(salida));
        }
        return { ok: true, salida };
      } catch (error) {
        if (error instanceof ErrorDeNegocio) {
          toast.error(error.message);
          return { ok: false, error };
        }
        toast.error("Algo salió mal al guardar. Intenta de nuevo.");
        throw error;
      } finally {
        await clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });
      }
    },
    [clienteConsultas, exito, mutateAsync],
  );

  return { ejecutar, pendiente: isPending };
}
