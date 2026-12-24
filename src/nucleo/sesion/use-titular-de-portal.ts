"use client";

import { useCallback } from "react";

import { useLista } from "../datos/hooks";
import { repoRoles, repoUsuarios } from "./repositorios";
import { storeSesion } from "./store";
import {
  titularDePortal,
  type PortalExterno,
  type TitularDePortal,
} from "./titular-de-portal";
import { useSesion } from "./use-sesion";

/** El titular cuyos datos muestra un portal externo en la sesión, y cómo cambiarlo. */
export function useTitularDePortal(portal: PortalExterno): TitularDePortal & {
  cargando: boolean;
  /** La sesión ya cargó y no tiene titular: ni ligado ni por supervisar. */
  sinTitular: boolean;
  elegir: (titularId: string) => void;
} {
  const { usuario, rol, cargando } = useSesion();
  const elegidoId = storeSesion((estado) => estado.titularesElegidos[portal]);
  const usuarios = useLista(repoUsuarios);
  const roles = useLista(repoRoles);
  const titular = titularDePortal(
    portal,
    { usuario, rol },
    elegidoId,
    usuarios.datos,
    roles.datos,
  );
  const elegir = useCallback(
    (titularId: string) => storeSesion.getState().elegirTitular(portal, titularId),
    [portal],
  );
  return {
    ...titular,
    cargando,
    sinTitular: !cargando && usuario !== undefined && titular.titularId === undefined,
    elegir,
  };
}
