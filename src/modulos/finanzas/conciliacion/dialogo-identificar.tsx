"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  MoneyAmount,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";

import type { DepositoBancario } from "../dominio/conciliacion";
import { identificarDeposito } from "../datos/servicios-pagos";
import {
  IDENTIFICAR_VACIO,
  esquemaIdentificar,
  type IdentificarFormulario,
} from "./esquemas";

/**
 * Identificar a mano un depósito sin identificar (decisión 6): se elige el
 * cliente y el depósito se aplica a sus cuentas abiertas, la más antigua primero.
 */
export function DialogoIdentificar({
  abierto,
  onAbiertoChange,
  deposito,
  clientes,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  deposito: DepositoBancario;
  clientes: readonly Cliente[];
}) {
  const form = useForm<IdentificarFormulario>({
    resolver: zodResolver(esquemaIdentificar),
    defaultValues: IDENTIFICAR_VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(IDENTIFICAR_VACIO);
    }
  }, [abierto, form]);

  const identificar = useMutacion({
    ejecutar: (valores: IdentificarFormulario) =>
      identificarDeposito(deposito.id, valores.clienteId),
    exito: (resultado) =>
      resultado.estado === "APLICADO"
        ? "Depósito identificado y aplicado."
        : "Depósito identificado; quedó un excedente por revisar.",
  });

  async function enviar(valores: IdentificarFormulario) {
    const resultado = await identificar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const opciones = clientes
    .filter((cliente) => cliente.activo)
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !identificar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Identificar depósito</DialogTitle>
          <DialogDescription>
            <MoneyAmount valor={deposito.monto} /> de {deposito.ordenante} · clave de
            rastreo <span className="font-mono">{deposito.claveRastreo}</span>
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <CampoFormulario
            etiqueta="Cliente"
            htmlFor="identificar-cliente"
            requerido
            error={errors.clienteId?.message}
            ayuda="Se aplica a sus cuentas abiertas de esta sucursal, la más antigua primero. Lo que sobre queda como excedente."
          >
            <Controller
              control={form.control}
              name="clienteId"
              render={({ field }) => (
                <SelectorBuscable
                  id="identificar-cliente"
                  opciones={opciones}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige el cliente"
                />
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={identificar.pendiente}
            textoGuardar="Identificar y aplicar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
