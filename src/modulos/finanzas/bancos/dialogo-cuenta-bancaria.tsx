"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";

import { CampoMonedaCuenta } from "../comun/campos-cuenta";
import type { CuentaBancaria } from "../dominio/tipos";
import { guardarCuentaBancaria } from "../datos/servicios";
import {
  cuentaBancariaVacia,
  esquemaCuentaBancaria,
  formularioDeCuentaBancaria,
  type CuentaBancariaFormulario,
  type CuentaBancariaValidada,
} from "./esquemas";

/** Alta y edición de una cuenta bancaria. Con movimientos, la moneda ya no cambia. */
export function DialogoCuentaBancaria({
  abierto,
  onAbiertoChange,
  cuenta,
  conMovimientos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta?: CuentaBancaria;
  conMovimientos: boolean;
}) {
  const fechaHoy = hoy();
  const form = useForm<CuentaBancariaFormulario, unknown, CuentaBancariaValidada>({
    resolver: zodResolver(esquemaCuentaBancaria),
    defaultValues: cuenta
      ? formularioDeCuentaBancaria(cuenta)
      : cuentaBancariaVacia(fechaHoy),
  });
  const { errors } = form.formState;
  const moneda = useWatch({ control: form.control, name: "moneda" });

  useEffect(() => {
    if (abierto) {
      form.reset(
        cuenta ? formularioDeCuentaBancaria(cuenta) : cuentaBancariaVacia(fechaHoy),
      );
    }
  }, [abierto, cuenta, fechaHoy, form]);

  const guardar = useMutacion({
    ejecutar: (valores: CuentaBancariaValidada) =>
      guardarCuentaBancaria(valores, cuenta?.id),
    exito: cuenta ? "Cuenta bancaria actualizada." : "Cuenta bancaria creada.",
  });

  async function enviar(valores: CuentaBancariaValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>
            {cuenta ? "Editar cuenta bancaria" : "Nueva cuenta bancaria"}
          </DialogTitle>
          <DialogDescription>
            {cuenta
              ? "El saldo se calcula: saldo inicial más ingresos menos egresos."
              : "Se registra en la sucursal activa. El saldo se calcula con sus movimientos."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Banco"
            htmlFor="banco-banco"
            requerido
            error={errors.banco?.message}
          >
            <Input
              id="banco-banco"
              placeholder="BBVA, Banorte…"
              aria-invalid={errors.banco ? true : undefined}
              {...form.register("banco")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Alias"
            htmlFor="banco-alias"
            requerido
            error={errors.alias?.message}
          >
            <Input
              id="banco-alias"
              placeholder="Operación, nómina…"
              aria-invalid={errors.alias ? true : undefined}
              {...form.register("alias")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Terminación"
            htmlFor="banco-terminacion"
            requerido
            error={errors.terminacion?.message}
            ayuda="Los últimos 4 dígitos de la cuenta."
          >
            <Input
              id="banco-terminacion"
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              className="font-mono"
              aria-invalid={errors.terminacion ? true : undefined}
              {...form.register("terminacion")}
            />
          </CampoFormulario>
          <Controller
            control={form.control}
            name="moneda"
            render={({ field }) => (
              <CampoMonedaCuenta
                id="banco-moneda"
                valor={field.value}
                onChange={field.onChange}
                disabled={conMovimientos}
                ayuda={
                  conMovimientos ? "No cambia porque ya tiene movimientos." : undefined
                }
              />
            )}
          />
          <CampoFormulario
            etiqueta="Saldo inicial"
            htmlFor="banco-saldo"
            requerido
            error={errors.saldoInicial?.message}
          >
            <Controller
              control={form.control}
              name="saldoInicial"
              render={({ field, fieldState }) => (
                <CampoMoneda
                  id="banco-saldo"
                  moneda={moneda}
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={fieldState.error ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha del saldo inicial"
            htmlFor="banco-fecha"
            requerido
            error={errors.fechaSaldoInicial?.message}
            ayuda="Anterior al primer movimiento."
          >
            <Input
              id="banco-fecha"
              type="date"
              aria-invalid={errors.fechaSaldoInicial ? true : undefined}
              {...form.register("fechaSaldoInicial")}
            />
          </CampoFormulario>
          {cuenta ? (
            <Controller
              control={form.control}
              name="activa"
              render={({ field }) => (
                <Label className="text-sm font-normal sm:col-span-2">
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                  Activa (se ofrece al registrar cobros y pagos)
                </Label>
              )}
            />
          ) : null}
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={cuenta ? "Guardar cambios" : "Crear cuenta bancaria"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
