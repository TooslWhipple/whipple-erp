"use client";

import Link from "next/link";
import { Store, Wallet } from "lucide-react";

import { EmptyState, SoloConPermiso } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";

/** Sin turno abierto no se vende: el aviso lleva a la Caja para abrirlo. */
export function AvisoSinCaja() {
  return (
    <EmptyState
      icono={Wallet}
      titulo="Abre tu caja para vender"
      descripcion="Sin un turno de caja abierto no se vende ni se cobra."
      accion={
        <SoloConPermiso permiso="punto-de-venta.caja.ver">
          <Link
            href="/punto-de-venta/caja"
            className={buttonVariants({ variant: "outline" })}
          >
            Ir a Caja
          </Link>
        </SoloConPermiso>
      }
    />
  );
}

/** Con «Todas» no hay caja ni almacén: se pide elegir la sucursal. */
export function AvisoSinSucursal() {
  return (
    <EmptyState
      icono={Store}
      titulo="Elige una sucursal"
      descripcion="La caja y la venta son de una sucursal: elígela en el selector de sucursal."
    />
  );
}
