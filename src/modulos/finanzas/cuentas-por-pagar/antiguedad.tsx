"use client";

import { useCallback } from "react";

import type { Proveedor } from "@/modulos/catalogos";
import type { FechaISO } from "@/nucleo/tipos";

import { VistaAntiguedad } from "../comun/vista-antiguedad";
import type { CuentaPorPagar } from "../dominio/tipos";

/** Antigüedad de lo que se debe a proveedores: gráfica por rango y proveedores con saldo vencido. */
export function AntiguedadPorPagar({
  cuentas,
  proveedores,
  hoy,
  cargando,
}: {
  cuentas: readonly CuentaPorPagar[];
  proveedores: readonly Proveedor[];
  hoy: FechaISO;
  cargando: boolean;
}) {
  const nombreDe = useCallback(
    (proveedorId: string) =>
      proveedores.find((p) => p.id === proveedorId)?.nombre ?? "Proveedor sin registro",
    [proveedores],
  );
  return (
    <VistaAntiguedad
      cuentas={cuentas}
      hoy={hoy}
      nombreDe={nombreDe}
      etiquetaTercero="Proveedor"
      cargando={cargando}
    />
  );
}
