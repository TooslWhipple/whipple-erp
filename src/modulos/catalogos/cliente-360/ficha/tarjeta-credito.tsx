"use client";

import type { ReactNode } from "react";
import Link from "next/link";

import { BarraProgreso, MoneyAmount, SectionCard, StatusChip } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ETIQUETA_SEMAFORO,
  TONO_SEMAFORO,
  resumenDeCreditoDeCliente,
  rutaDeEstadoDeCuenta,
} from "@/modulos/finanzas";
import { useConsulta } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

/*
 * Cartera y crédito del cliente en la ficha 360 (decisión 6 del sub-plan 08
 * del catálogo 88), del resumen que deja el 09 en `finanzas`. La cartera sale
 * con el módulo `finanzas` activo; la línea, con `credito-y-estado-de-cuenta`
 * prendida; el enlace al estado de cuenta, solo con `finanzas.credito.ver`.
 * El semáforo se nombra y se colorea con las etiquetas y tonos de `finanzas`.
 */

function Renglon({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <span className="text-texto-secundario">{etiqueta}</span>
      <span className="text-texto">{children}</span>
    </div>
  );
}

/** Cartera (saldo, vencido y próximo vencimiento) y, con la solución, la línea de crédito. */
export function TarjetasDeCredito({ clienteId }: { clienteId: string }) {
  const conCredito = useSolucionActiva("credito-y-estado-de-cuenta");
  const verEstadoDeCuenta = usePermiso("finanzas.credito.ver");
  const resumen = useConsulta(["finanzas.credito", "resumen", clienteId], () =>
    resumenDeCreditoDeCliente(clienteId),
  );

  if (resumen.cargando || !resumen.datos) {
    return <Skeleton className="h-36 rounded-lg" />;
  }
  const datos = resumen.datos;
  const semaforo = {
    etiqueta: ETIQUETA_SEMAFORO[datos.semaforo],
    tono: TONO_SEMAFORO[datos.semaforo],
  };

  return (
    <>
      <SectionCard titulo="Cartera">
        <Renglon etiqueta="Saldo por cobrar">
          <MoneyAmount valor={datos.saldo} />
        </Renglon>
        <Renglon etiqueta="Vencido">
          <MoneyAmount
            valor={datos.vencido}
            className={datos.vencido > 0 ? "text-peligro" : undefined}
          />
        </Renglon>
        <Renglon etiqueta="Próximo vencimiento">
          {datos.proximoVencimiento
            ? formatFecha(datos.proximoVencimiento)
            : "Sin vencimientos"}
        </Renglon>
      </SectionCard>
      {conCredito ? (
        <SectionCard
          titulo="Crédito"
          extra={<StatusChip tono={semaforo.tono} etiqueta={semaforo.etiqueta} />}
        >
          {datos.linea ? (
            <>
              <Renglon etiqueta="Línea">
                <MoneyAmount valor={datos.linea.limite} />
              </Renglon>
              <Renglon etiqueta="Disponible">
                <MoneyAmount valor={datos.disponible ?? 0} />
              </Renglon>
              <div className="pt-2">
                <BarraProgreso
                  valor={datos.porcentajeDisponible ?? 0}
                  tono={semaforo.tono}
                  etiqueta="Crédito disponible"
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-texto-secundario">
              El cliente no tiene línea de crédito: compra de contado.
            </p>
          )}
          {verEstadoDeCuenta ? (
            <Link
              href={rutaDeEstadoDeCuenta(clienteId)}
              className="mt-3 inline-block text-sm text-marca hover:underline"
            >
              Ver estado de cuenta
            </Link>
          ) : null}
        </SectionCard>
      ) : null}
    </>
  );
}
