"use client";

import type { ReactNode } from "react";

import { VistaComoTitular } from "@/components/shared";
import {
  ID_CLIENTE_PUBLICO_EN_GENERAL,
  repoClientes,
  type Cliente,
} from "@/modulos/catalogos";

/** «Público en general» agrupa ventas de mostrador: no es alguien que entre a un portal. */
function esPersonaDelPortal(cliente: Cliente): boolean {
  return cliente.id !== ID_CLIENTE_PUBLICO_EN_GENERAL;
}

/** El portal del cliente, como el cliente de la sesión o el que elija quien supervisa. */
export function VistaDeCliente({ children }: { children: ReactNode }) {
  return (
    <VistaComoTitular portal="cliente" repo={repoClientes} incluir={esPersonaDelPortal}>
      {children}
    </VistaComoTitular>
  );
}
