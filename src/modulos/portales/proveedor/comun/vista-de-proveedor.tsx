"use client";

import type { ReactNode } from "react";

import { VistaComoTitular } from "@/components/shared";
import { repoProveedores } from "@/modulos/catalogos";

/** El portal de proveedores, como el proveedor de la sesión o el que elija quien supervisa. */
export function VistaDeProveedor({ children }: { children: ReactNode }) {
  return (
    <VistaComoTitular portal="proveedor" repo={repoProveedores}>
      {children}
    </VistaComoTitular>
  );
}
