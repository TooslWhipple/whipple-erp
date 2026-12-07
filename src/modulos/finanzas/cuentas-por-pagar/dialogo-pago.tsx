"use client";

import { DialogoPago } from "../comun/dialogo-pago";
import type { CuentaPorPagar } from "../dominio/tipos";

/** Registrar un pago a proveedor: la referencia es obligatoria. */
export function DialogoPagoProveedor({
  abierto,
  onAbiertoChange,
  cuenta,
  proveedor,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta: CuentaPorPagar;
  proveedor: string;
}) {
  return (
    <DialogoPago
      abierto={abierto}
      onAbiertoChange={onAbiertoChange}
      tipo="PAGO"
      cuenta={cuenta}
      tercero={proveedor}
      referenciaObligatoria
    />
  );
}
