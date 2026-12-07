"use client";

import { useCallback } from "react";

import type { Cliente } from "@/modulos/catalogos";
import type { FechaISO } from "@/nucleo/tipos";

import { VistaAntiguedad } from "../comun/vista-antiguedad";
import type { CuentaPorCobrar } from "../dominio/tipos";

/** Antigüedad de la cartera por cobrar: gráfica por rango y clientes con saldo vencido. */
export function AntiguedadPorCobrar({
  cuentas,
  clientes,
  hoy,
  cargando,
}: {
  cuentas: readonly CuentaPorCobrar[];
  clientes: readonly Cliente[];
  hoy: FechaISO;
  cargando: boolean;
}) {
  const nombreDe = useCallback(
    (clienteId: string) =>
      clientes.find((c) => c.id === clienteId)?.nombre ?? "Cliente sin registro",
    [clientes],
  );
  return (
    <VistaAntiguedad
      cuentas={cuentas}
      hoy={hoy}
      nombreDe={nombreDe}
      etiquetaTercero="Cliente"
      cargando={cargando}
    />
  );
}
