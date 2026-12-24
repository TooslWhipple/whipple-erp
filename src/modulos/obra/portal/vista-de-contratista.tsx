"use client";

import type { ReactNode } from "react";

import { VistaComoTitular } from "@/components/shared";
import { repoProveedores, type Proveedor } from "@/modulos/catalogos";

function esContratista(proveedor: Proveedor): boolean {
  return proveedor.esContratista;
}

/** «Mis licitaciones», como el contratista de la sesión o el que elija quien supervisa. */
export function VistaDeContratista({ children }: { children: ReactNode }) {
  return (
    <VistaComoTitular portal="contratista" repo={repoProveedores} incluir={esContratista}>
      {children}
    </VistaComoTitular>
  );
}
