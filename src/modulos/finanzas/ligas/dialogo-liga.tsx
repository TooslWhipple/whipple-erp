"use client";

import { useState, type FormEvent } from "react";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import type { LigaDePago } from "../dominio/liga";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { crearLigaDePago } from "../datos/servicios-pagos";

/** Nueva liga de pago: se elige una cuenta por cobrar en pesos con saldo; la liga es por su saldo. */
export function DialogoLiga({
  abierto,
  onAbiertoChange,
  cuentas,
  nombreCliente,
  onCreada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuentas: readonly CuentaPorCobrar[];
  nombreCliente: ReadonlyMap<string, string>;
  onCreada: (liga: LigaDePago) => void;
}) {
  const [cuentaId, setCuentaId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  /** Al cerrar se limpia: la próxima vez abre vacío. */
  function cambiarAbierto(abrir: boolean) {
    if (!abrir) {
      setCuentaId(undefined);
      setError(undefined);
    }
    onAbiertoChange(abrir);
  }

  const crear = useMutacion({
    ejecutar: (id: string) => crearLigaDePago(id),
    exito: (liga) => `Liga de pago por ${formatMoneda(liga.monto)} creada.`,
  });

  const opciones = cuentas
    .filter((cuenta) => !cuenta.cancelada && cuenta.moneda === "MXN" && cuenta.saldo > 0)
    .map((cuenta) => ({
      valor: cuenta.id,
      etiqueta: `${cuenta.folio} · ${nombreCliente.get(cuenta.clienteId) ?? "Cliente"}`,
      descripcion: `Saldo ${formatMoneda(cuenta.saldo)}`,
    }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!cuentaId) {
      setError("Elige la cuenta por cobrar.");
      return;
    }
    const resultado = await crear.ejecutar(cuentaId);
    if (resultado.ok) {
      onCreada(resultado.salida);
      cambiarAbierto(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !crear.pendiente && cambiarAbierto(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Nueva liga de pago</DialogTitle>
          <DialogDescription>
            Es por el saldo de la cuenta y vence en 7 días.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          <CampoFormulario
            etiqueta="Cuenta por cobrar"
            htmlFor="liga-cuenta"
            requerido
            error={error}
          >
            <SelectorBuscable
              id="liga-cuenta"
              opciones={opciones}
              valor={cuentaId}
              onChange={(valor) => {
                setCuentaId(valor);
                setError(undefined);
              }}
              marcador="Elige la cuenta"
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => cambiarAbierto(false)}
            pendiente={crear.pendiente}
            textoGuardar="Crear liga"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
