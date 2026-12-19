"use client";

import { useState } from "react";
import { CircleCheck, CircleDashed, CreditCard, Landmark, Store } from "lucide-react";

import { MoneyAmount, SoloConPermiso, VistaTelefono } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMomento } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { verificacionesDeDeposito } from "../conciliacion/agregados";
import { ETIQUETA_ORIGEN_DEPOSITO, type DepositoBancario } from "../dominio/conciliacion";
import { pagarLigaDeDemostracion } from "../datos/servicios-pagos";
import { pieDeLiga, type FilaLiga } from "./agregados";

type FormaDePago = "TRANSFERENCIA" | "TARJETA" | "SUCURSAL";

const FORMAS: readonly {
  valor: FormaDePago;
  titulo: string;
  detalle: string;
  icono: typeof Landmark;
}[] = [
  {
    valor: "TRANSFERENCIA",
    titulo: "Transferencia SPEI",
    detalle: "CLABE única · se aplica sola",
    icono: Landmark,
  },
  { valor: "TARJETA", titulo: "Tarjeta", detalle: "Débito o crédito", icono: CreditCard },
  {
    valor: "SUCURSAL",
    titulo: "En sucursal",
    detalle: "Con tu número de pedido",
    icono: Store,
  },
];

/**
 * Los dos teléfonos de la captura p23-1: a la izquierda el cliente que abre
 * la liga y elige cómo pagar; a la derecha la confirmación, con solo lo que
 * de verdad pasó (decisión 8). «Pagar ahora» crea un depósito de
 * demostración y lo concilia en el momento.
 */
export function VistaCliente({
  fila,
  deposito,
  folioDeCuenta,
}: {
  fila: FilaLiga;
  deposito: DepositoBancario | undefined;
  folioDeCuenta: ReadonlyMap<string, string>;
}) {
  const [forma, setForma] = useState<FormaDePago>("TRANSFERENCIA");
  const pagar = useMutacion({
    ejecutar: (elegida: "TRANSFERENCIA" | "TARJETA") =>
      pagarLigaDeDemostracion(fila.liga.id, elegida),
    exito: (resultado) =>
      resultado.estado === "APLICADO"
        ? "Pago recibido y conciliado."
        : "Pago recibido; quedó por revisar en Conciliación bancaria.",
  });
  const pagable = fila.estado === "ACTIVA";
  const monto = Math.min(fila.liga.monto, fila.saldoDeCuenta);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <VistaTelefono titulo="Pago seguro">
        <div className="space-y-1">
          <p className="text-xs text-texto-secundario">Pago de pedido {fila.folio}</p>
          <MoneyAmount
            valor={pagable ? monto : fila.liga.monto}
            className="block text-2xl font-semibold"
          />
          <p className="text-xs text-texto-secundario">{pieDeLiga(fila)}</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="pb-1 text-sm font-medium">¿Cómo quieres pagar?</legend>
          {FORMAS.map((opcion) => {
            const Icono = opcion.icono;
            const elegida = forma === opcion.valor;
            return (
              <button
                key={opcion.valor}
                type="button"
                aria-pressed={elegida}
                disabled={!pagable}
                onClick={() => setForma(opcion.valor)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-60",
                  elegida ? "border-marca bg-marca-sutil" : "border-borde bg-superficie",
                )}
              >
                <Icono aria-hidden className="size-4 shrink-0" />
                <span className="flex flex-col">
                  <span className="font-medium">{opcion.titulo}</span>
                  <span className="text-xs text-texto-secundario">{opcion.detalle}</span>
                </span>
              </button>
            );
          })}
        </fieldset>
        {forma === "SUCURSAL" && pagable ? (
          <p className="text-xs text-texto-secundario">
            En sucursal se cobra desde Cobranza con el folio {fila.folio}.
          </p>
        ) : null}
        <SoloConPermiso permiso="finanzas.ligas.crear">
          <Button
            className="w-full"
            disabled={!pagable || forma === "SUCURSAL" || pagar.pendiente}
            onClick={() => {
              if (forma !== "SUCURSAL") void pagar.ejecutar(forma);
            }}
          >
            Pagar ahora
          </Button>
        </SoloConPermiso>
      </VistaTelefono>

      <VistaTelefono titulo="Confirmación">
        {deposito ? (
          <>
            <div className="space-y-1 text-center">
              <CircleCheck aria-hidden className="mx-auto size-8 text-exito" />
              <p className="text-base font-semibold">Pago recibido</p>
              <MoneyAmount
                valor={deposito.monto}
                className="block text-xl font-semibold"
              />
              <p className="text-xs text-texto-secundario">
                {ETIQUETA_ORIGEN_DEPOSITO[deposito.origen]} ·{" "}
                {formatMomento(deposito.recibidoEn)}
                {deposito.estado === "APLICADO" ? " · conciliado automáticamente" : ""}
              </p>
            </div>
            <ul className="space-y-2">
              {verificacionesDeDeposito(deposito, folioDeCuenta).map((verificacion) => {
                const Icono = verificacion.hecha ? CircleCheck : CircleDashed;
                return (
                  <li key={verificacion.etiqueta} className="flex items-start gap-2">
                    <Icono
                      aria-hidden
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        verificacion.hecha ? "text-exito" : "text-texto-secundario",
                      )}
                    />
                    <span className="flex flex-col">
                      <span>{verificacion.etiqueta}</span>
                      {verificacion.hecha ? null : (
                        <span className="text-xs text-texto-secundario">
                          {verificacion.detalle}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-texto-secundario">
              Saldo de la cuenta: <MoneyAmount valor={fila.saldoDeCuenta} />
            </p>
            <p className="border-t border-borde pt-2 text-center text-xs text-texto-secundario">
              Sin validar transferencias a mano
            </p>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-texto-secundario">
            <CircleDashed aria-hidden className="size-8" />
            <p>Esperando el pago del cliente.</p>
            <p className="text-xs">
              Saldo de la cuenta: <MoneyAmount valor={fila.saldoDeCuenta} />
            </p>
          </div>
        )}
      </VistaTelefono>
    </div>
  );
}
