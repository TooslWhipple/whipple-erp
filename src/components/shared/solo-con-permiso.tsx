"use client";

import type { ReactNode } from "react";

import { usePermiso } from "@/nucleo/sesion/use-sesion";

/** Pinta `children` solo si el rol de la sesión tiene el permiso; si no, `alterno`. */
export function SoloConPermiso({
  permiso,
  children,
  alterno = null,
}: {
  permiso: string;
  children: ReactNode;
  alterno?: ReactNode;
}) {
  return usePermiso(permiso) ? children : alterno;
}
