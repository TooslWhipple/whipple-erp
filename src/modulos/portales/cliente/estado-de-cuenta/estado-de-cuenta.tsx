"use client";

import { ScrollText } from "lucide-react";

import { EmptyState, KpiCard, MoneyAmount, StatusChip } from "@/components/shared";
import { formatCantidad, formatFecha, formatMoneda } from "@/nucleo/formato";

import {
  MarcoDelPortalCliente,
  SolucionApagada,
  TarjetaDelPortal,
  TituloDeSeccion,
} from "../comun/piezas";
import { usePortalCliente } from "../comun/use-portal-cliente";

/**
 * Estado de cuenta del cliente (decisiones 10 y 27): el del sub-plan 09 con
 * todas sus cuentas por cobrar no canceladas, sean o no de renta. Saldo,
 * vencido, próximo vencimiento y movimientos, del más reciente al más antiguo.
 * Lista y no genera archivos.
 */
export function EstadoDeCuentaDelCliente() {
  const portal = usePortalCliente();
  return (
    <MarcoDelPortalCliente
      portal={portal}
      titulo="Estado de cuenta del cliente"
      descripcion="Tu saldo, lo vencido y tus cargos y abonos."
    >
      {(datos) => {
        const estado = datos.estadoDeCuenta;
        if (!estado) {
          return (
            <SolucionApagada
              soluciones={["credito-y-estado-de-cuenta"]}
              que="Tu estado de cuenta"
            />
          );
        }
        return (
          <>
            <div className="grid gap-2">
              <KpiCard etiqueta="Saldo actual" valor={formatMoneda(estado.saldoActual)} />
              <KpiCard
                etiqueta="Vencido"
                valor={formatMoneda(estado.vencido)}
                tono={estado.vencido > 0 ? "peligro" : "positivo"}
              />
            </div>
            <p className="text-xs text-texto-secundario">
              {estado.proximoVencimiento
                ? `Próximo vencimiento: ${formatFecha(estado.proximoVencimiento)}`
                : "Sin vencimientos próximos."}
            </p>
            {estado.enDolares.length > 0 ? (
              <p className="rounded-md bg-superficie-hundida p-2 text-xs text-texto-secundario">
                {`${formatCantidad(estado.enDolares.length, "cuenta", "cuentas")} en dólares no se suman al saldo.`}
              </p>
            ) : null}
            <TituloDeSeccion>Movimientos</TituloDeSeccion>
            {estado.movimientos.length === 0 ? (
              <EmptyState
                icono={ScrollText}
                titulo="Sin movimientos"
                descripcion="Aquí verás tus cargos y tus pagos."
              />
            ) : (
              <ul className="space-y-2">
                {estado.movimientos.map((movimiento) => (
                  <li key={`${movimiento.tipo}-${movimiento.id}`}>
                    <TarjetaDelPortal>
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block font-medium break-words">
                            {movimiento.concepto}
                          </span>
                          <span className="text-xs text-texto-secundario">
                            {formatFecha(movimiento.fecha)}
                          </span>
                        </span>
                        <StatusChip
                          tono={movimiento.tono}
                          etiqueta={movimiento.estatus}
                        />
                      </div>
                      <p className="flex items-baseline justify-between text-sm">
                        <span className="text-texto-secundario">
                          {movimiento.tipo === "CARGO" ? "Cargo" : "Abono"}
                        </span>
                        <MoneyAmount
                          valor={
                            movimiento.tipo === "CARGO"
                              ? movimiento.cargo
                              : movimiento.abono
                          }
                          className="font-medium"
                        />
                      </p>
                    </TarjetaDelPortal>
                  </li>
                ))}
              </ul>
            )}
          </>
        );
      }}
    </MarcoDelPortalCliente>
  );
}
