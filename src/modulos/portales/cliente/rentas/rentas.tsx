"use client";

import { useState } from "react";
import { Receipt } from "lucide-react";

import { EmptyState, MoneyAmount, SoloConPermiso, StatusChip } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  ETIQUETA_ESTADO_CUENTA,
  TONO_ESTADO_CUENTA,
  type LigaDePago,
} from "@/modulos/finanzas";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad, formatFecha } from "@/nucleo/formato";

import {
  MarcoDelPortalCliente,
  SolucionApagada,
  TarjetaDelPortal,
} from "../comun/piezas";
import { usePortalCliente } from "../comun/use-portal-cliente";
import { prepararPago } from "../datos/servicios";
import type { FilaDeRenta } from "../dominio/tipos";
import { DialogoPago } from "./dialogo-pago";

/**
 * Mis rentas (decisiones 10 y 13): cada renta y recargo con su estado y su
 * vencimiento, de la más reciente a la más antigua. Con «Pagos y
 * conciliación» prendida y el permiso de pagar, «Pagar» prepara la liga.
 */
export function RentasDelCliente() {
  const portal = usePortalCliente();
  const { opciones } = portal;
  const [pago, setPago] = useState<{ renta: FilaDeRenta; liga: LigaDePago } | null>(null);
  const preparar = useMutacion({
    ejecutar: async ({
      clienteId,
      renta,
    }: {
      clienteId: string;
      renta: FilaDeRenta;
    }) => ({
      renta,
      liga: await prepararPago(clienteId, renta.id),
    }),
  });

  return (
    <MarcoDelPortalCliente
      portal={portal}
      titulo="Mis rentas"
      descripcion="Tus rentas y recargos con su estado; paga en línea por liga."
    >
      {(datos) =>
        !opciones.rentas ? (
          <SolucionApagada
            soluciones={["cobranza-de-rentas", "alta-de-espacio"]}
            que="La lista de tus rentas"
          />
        ) : datos.rentas.length === 0 ? (
          <EmptyState
            icono={Receipt}
            titulo="No tienes rentas emitidas"
            descripcion="Tu renta se emite cada mes en el aniversario de tu contrato."
          />
        ) : (
          <>
            <p className="text-xs text-texto-secundario">
              {formatCantidad(datos.rentas.length, "cuenta", "cuentas")}
            </p>
            {opciones.pagos ? null : (
              <p className="rounded-md bg-superficie-hundida p-2 text-xs text-texto-secundario">
                El pago en línea no está disponible por ahora: paga en la administración.
              </p>
            )}
            <ul className="space-y-2">
              {datos.rentas.map((renta) => (
                <li key={renta.id}>
                  <TarjetaDelPortal>
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block font-medium break-words">
                          {renta.descripcion}
                        </span>
                        <span className="font-mono text-xs text-texto-secundario">
                          {renta.folio}
                        </span>
                      </span>
                      <StatusChip
                        tono={TONO_ESTADO_CUENTA[renta.estado]}
                        etiqueta={ETIQUETA_ESTADO_CUENTA[renta.estado]}
                      />
                    </div>
                    <div className="flex items-baseline justify-between gap-2 text-xs text-texto-secundario">
                      <span>{`Vence ${formatFecha(renta.fechaVencimiento)}`}</span>
                      <span>
                        Total <MoneyAmount valor={renta.total} />
                      </span>
                    </div>
                    {renta.saldo > 0 ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm">
                          Saldo{" "}
                          <MoneyAmount valor={renta.saldo} className="font-semibold" />
                        </span>
                        {opciones.pagos ? (
                          <SoloConPermiso permiso="portales.cliente-rentas.pagar">
                            <Button
                              size="sm"
                              disabled={preparar.pendiente}
                              onClick={() =>
                                void preparar
                                  .ejecutar({ clienteId: datos.cliente.id, renta })
                                  .then((resultado) => {
                                    if (resultado.ok) setPago(resultado.salida);
                                  })
                              }
                            >
                              Pagar
                            </Button>
                          </SoloConPermiso>
                        ) : null}
                      </div>
                    ) : null}
                  </TarjetaDelPortal>
                </li>
              ))}
            </ul>
            {pago ? (
              <DialogoPago
                clienteId={datos.cliente.id}
                renta={pago.renta}
                liga={pago.liga}
                onCerrar={() => setPago(null)}
              />
            ) : null}
          </>
        )
      }
    </MarcoDelPortalCliente>
  );
}
