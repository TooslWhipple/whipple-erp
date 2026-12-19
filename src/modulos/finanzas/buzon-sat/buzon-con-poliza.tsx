"use client";

import { proponerPolizaDeCuenta } from "@/modulos/contabilidad";
import { useModuloActivo, useSolucionActiva } from "@/nucleo/modulos/configuracion";

import type { CuentaPorCobrar, CuentaPorPagar } from "../dominio/tipos";
import { PantallaBuzonSat } from "./buzon-sat";

/** Propone la póliza de la cuenta recién registrada y devuelve su folio. */
async function sugerirPoliza(
  cuenta: CuentaPorCobrar | CuentaPorPagar,
): Promise<{ folio: string } | undefined> {
  const poliza = await proponerPolizaDeCuenta(cuenta.id);
  return poliza ? { folio: poliza.folio } : undefined;
}

/**
 * De la factura a la póliza (decisión 2 del sub-plan 09 del catálogo 88): el
 * Buzón SAT con la contabilidad automática conectada. Es el único archivo de
 * finanzas que importa contabilidad; no lo reexporta el índice de finanzas y
 * lo carga la página. Con la solución apagada, el buzón se comporta como antes.
 */
export function BuzonSatConPoliza() {
  const contabilidad = useModuloActivo("contabilidad");
  const automatica = useSolucionActiva("contabilidad-automatica");
  return (
    <PantallaBuzonSat
      alRegistrar={contabilidad && automatica ? sugerirPoliza : undefined}
    />
  );
}
