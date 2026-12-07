"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";

import { DialogoConfirmar, MoneyAmount } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { ETIQUETA_METODO_PAGO } from "../dominio/cuentas";
import type { CuentaBancaria, CuentaBase, Pago } from "../dominio/tipos";
import { anularPago } from "../datos/servicios";
import { nombreDeBanco } from "./dialogo-pago";

/**
 * Cobros o pagos de una cuenta, del más reciente al más antiguo, con la acción
 * de anular (con confirmación) para quien tiene el permiso de registrarlos.
 */
export function PagosDeCuenta({
  cuenta,
  pagos,
  bancos,
  permisoAnular,
}: {
  cuenta: CuentaBase;
  pagos: readonly Pago[];
  bancos: readonly CuentaBancaria[];
  permisoAnular: string;
}) {
  const puedeAnular = usePermiso(permisoAnular);
  const [porAnular, setPorAnular] = useState<Pago | null>(null);
  const anular = useMutacion({
    ejecutar: (pago: Pago) => anularPago(pago.id),
    exito: "Pago anulado; el saldo de la cuenta se restableció.",
  });

  const propios = [...pagos]
    .filter((pago) => pago.cuentaId === cuenta.id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));

  if (propios.length === 0) {
    return <p className="text-texto-secundario">Todavía no hay movimientos.</p>;
  }

  const palabra = propios[0].tipo === "COBRO" ? "cobro" : "pago";

  return (
    <>
      <ul className="divide-y divide-borde rounded-lg border border-borde">
        {propios.map((pago) => {
          const banco = bancos.find((b) => b.id === pago.cuentaBancariaId);
          return (
            <li key={pago.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="tabular-nums">{formatFecha(pago.fecha)}</span>
                  <MoneyAmount
                    valor={pago.monto}
                    moneda={cuenta.moneda}
                    className="font-medium"
                  />
                </p>
                <p className="truncate text-xs text-texto-secundario">
                  {ETIQUETA_METODO_PAGO[pago.metodo]}
                  {pago.referencia ? ` · ${pago.referencia}` : ""}
                  {banco ? ` · ${nombreDeBanco(banco)}` : ""}
                </p>
              </div>
              {puedeAnular && !cuenta.cancelada ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Anular ${palabra} del ${formatFecha(pago.fecha)}`}
                  onClick={() => setPorAnular(pago)}
                >
                  <Undo2 aria-hidden />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <DialogoConfirmar
        abierto={porAnular !== null}
        onAbiertoChange={(abrir) => !abrir && setPorAnular(null)}
        destructivo
        titulo={`¿Anular el ${palabra} de ${porAnular ? formatMoneda(porAnular.monto, cuenta.moneda) : ""}?`}
        descripcion={`Se elimina el ${palabra}, el saldo de ${cuenta.folio} vuelve a subir y, si cayó en una cuenta bancaria, se borra su movimiento. Queda registrado en la bitácora.`}
        textoConfirmar={`Anular ${palabra}`}
        onConfirmar={async () => {
          if (porAnular) {
            const resultado = await anular.ejecutar(porAnular);
            if (resultado.ok) {
              setPorAnular(null);
            }
          }
        }}
      />
    </>
  );
}
