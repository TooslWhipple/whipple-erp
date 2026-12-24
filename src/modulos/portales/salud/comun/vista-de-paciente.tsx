"use client";

import type { ReactNode } from "react";

import { VistaComoTitular } from "@/components/shared";

import { repoPacientes } from "../datos/repositorios";

/** La app de salud, como el paciente de la sesión o el que elija quien supervisa. */
export function VistaDePaciente({ children }: { children: ReactNode }) {
  return (
    <VistaComoTitular portal="paciente" repo={repoPacientes}>
      {children}
    </VistaComoTitular>
  );
}
