"use client";

import { useCallback } from "react";

import { useLista } from "../datos/hooks";
import { useStoreHidratado } from "../hidratacion";
import { puede, sucursalActivaDe, sucursalAlCambiar } from "./permisos";
import { repoRoles, repoUsuarios } from "./repositorios";
import { storeSesion } from "./store";
import type { Rol, Usuario } from "./tipos";

/**
 * Sesión demo. Usuario y rol salen de la capa de datos, así editar el usuario
 * o su rol se refleja sin recargar; el store guarda solo ids.
 */
export function useSesion(): {
  usuario: Usuario | undefined;
  rol: Rol | undefined;
  cargando: boolean;
  sucursalActivaId: string | null;
  iniciar(usuarioId: string): void;
  cerrar(): void;
  cambiarSucursal(sucursalId: string | null): void;
} {
  const hidratado = useStoreHidratado(storeSesion);
  const usuarioId = storeSesion((estado) => estado.usuarioId);
  const sucursalElegidaId = storeSesion((estado) => estado.sucursalElegidaId);
  const usuarios = useLista(repoUsuarios);
  const roles = useLista(repoRoles);

  const usuario =
    usuarioId === null ? undefined : usuarios.datos.find((u) => u.id === usuarioId);
  const rol = usuario ? roles.datos.find((r) => r.id === usuario.rolId) : undefined;
  const cargando =
    !hidratado || (usuarioId !== null && (usuarios.cargando || roles.cargando));

  const listaUsuarios = usuarios.datos;
  const iniciar = useCallback(
    (id: string) => {
      // La sucursal sale de la fila ya cargada (la misma consulta que usa /entrar).
      const elegido = listaUsuarios.find((u) => u.id === id);
      storeSesion.getState().fijarSesion(id, elegido?.sucursalId ?? null);
    },
    [listaUsuarios],
  );

  const cerrar = useCallback(() => {
    storeSesion.getState().limpiar();
  }, []);

  const cambiarSucursal = useCallback(
    (sucursalId: string | null) => {
      const actual = storeSesion.getState().sucursalElegidaId;
      storeSesion
        .getState()
        .fijarSucursalElegida(sucursalAlCambiar(rol, actual, sucursalId));
    },
    [rol],
  );

  return {
    usuario,
    rol,
    cargando,
    sucursalActivaId: sucursalActivaDe(rol, usuario, sucursalElegidaId),
    iniciar,
    cerrar,
    cambiarSucursal,
  };
}

/** `true` si el rol de la sesión tiene el permiso. */
export function usePermiso(codigo: string): boolean {
  const { rol } = useSesion();
  return puede(rol, codigo);
}
