"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, MoneyAmount } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";

import { nombreDeBanco } from "../comun/dialogo-pago";
import type { CierreDiario } from "../dominio/cierres";
import type { CuentaBancaria } from "../dominio/tipos";
import { integrarCierre } from "../datos/servicios-cierres";
import { esquemaIntegrar, type IntegrarFormulario } from "./esquemas";

/** Integrar el cierre al ERP: el efectivo entregado se deposita en un banco de la sucursal. */
export function DialogoIntegrar({
  abierto,
  onAbiertoChange,
  cierre,
  asesor,
  bancos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cierre: CierreDiario;
  asesor: string;
  bancos: readonly CuentaBancaria[];
}) {
  const disponibles = bancos.filter(
    (banco) =>
      banco.activa && banco.moneda === "MXN" && banco.sucursalId === cierre.sucursalId,
  );
  const inicial: IntegrarFormulario = { cuentaBancariaId: disponibles[0]?.id ?? "" };
  const form = useForm<IntegrarFormulario>({
    resolver: zodResolver(esquemaIntegrar),
    defaultValues: inicial,
  });
  const { errors } = form.formState;
  const primero = disponibles[0]?.id ?? "";

  useEffect(() => {
    if (abierto) {
      form.reset({ cuentaBancariaId: primero });
    }
  }, [abierto, form, primero]);

  const integrar = useMutacion({
    ejecutar: (valores: IntegrarFormulario) =>
      integrarCierre(cierre.id, valores.cuentaBancariaId),
    exito: "Efectivo depositado; el cierre quedó integrado.",
  });

  async function enviar(valores: IntegrarFormulario) {
    const resultado = await integrar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const items = Object.fromEntries(
    disponibles.map((banco) => [banco.id, nombreDeBanco(banco)]),
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !integrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Integrar al ERP</DialogTitle>
          <DialogDescription>
            Cierre de {asesor} del {formatFecha(cierre.fecha)}: se deposita{" "}
            <MoneyAmount valor={cierre.efectivoEntregado} /> en efectivo.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <CampoFormulario
            etiqueta="Cuenta bancaria"
            htmlFor="integrar-banco"
            requerido
            error={errors.cuentaBancariaId?.message}
          >
            <Controller
              control={form.control}
              name="cuentaBancariaId"
              render={({ field }) => (
                <Select
                  items={items}
                  value={field.value || null}
                  onValueChange={(valor) =>
                    field.onChange(valor === null ? "" : String(valor))
                  }
                >
                  <SelectTrigger id="integrar-banco" className="w-full">
                    <SelectValue placeholder="Elige la cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    {disponibles.map((banco) => (
                      <SelectItem key={banco.id} value={banco.id}>
                        {nombreDeBanco(banco)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={integrar.pendiente}
            textoGuardar="Depositar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
