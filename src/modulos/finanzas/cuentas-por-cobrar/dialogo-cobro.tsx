"use client";

import { DialogoPago } from "../comun/dialogo-pago";
import type { CuentaPorCobrar } from "../dominio/tipos";

/** Registrar un cobro: la referencia es opcional (un cobro en efectivo no la lleva). */
export function DialogoCobro({
  abierto,
  onAbiertoChange,
  cuenta,
  cliente,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta: CuentaPorCobrar;
  cliente: string;
}) {
  return (
    <DialogoPago
      abierto={abierto}
      onAbiertoChange={onAbiertoChange}
      tipo="COBRO"
      cuenta={cuenta}
      tercero={cliente}
      referenciaObligatoria={false}
    />
  );
}
