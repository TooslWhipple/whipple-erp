"use client";

import type { ReactNode } from "react";

import { VistaComoTitular } from "@/components/shared";

import { repoInversionistas } from "../datos/repositorios";

/** El portal de inversionistas, como el inversionista de la sesión o el que elija quien supervisa. */
export function VistaDeInversionista({ children }: { children: ReactNode }) {
  return (
    <VistaComoTitular portal="inversionista" repo={repoInversionistas}>
      {children}
    </VistaComoTitular>
  );
}
