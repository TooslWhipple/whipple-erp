"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  SegmentedControl,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatMoneda } from "@/nucleo/formato";
import { useMutacion } from "@/nucleo/datos/hooks";

import {
  ETIQUETA_ORIGEN_HOJA,
  ETIQUETA_TIPO_HOJA,
  type OrigenHoja,
  type TipoHoja,
} from "../dominio/hojas-recuperacion";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { crearHoja } from "../datos/servicios-hojas";
import { esquemaHoja, hojaVacia, type HojaFormulario } from "./esquemas";

const TIPOS: readonly TipoHoja[] = ["SALDO", "MERCANCIA"];
const ORIGENES: readonly OrigenHoja[] = ["COBRANZA", "ATENCION_AL_CLIENTE"];

/**
 * Nueva hoja de recuperación sobre una cuenta vencida recuperable: de saldo
 * (por el saldo de la cuenta) o de mercancía (el artículo se escribe a mano:
 * finanzas no lee las partidas de ventas).
 */
export function DialogoHoja({
  abierto,
  onAbiertoChange,
  elegibles,
  nombreDe,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  elegibles: readonly CuentaPorCobrar[];
  nombreDe: (clienteId: string) => string;
}) {
  const form = useForm<HojaFormulario>({
    resolver: zodResolver(esquemaHoja),
    defaultValues: hojaVacia(),
  });
  const { errors } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });

  useEffect(() => {
    if (abierto) form.reset(hojaVacia());
  }, [abierto, form]);

  const crear = useMutacion({
    ejecutar: (valores: HojaFormulario) =>
      crearHoja({
        tipo: valores.tipo,
        origen: valores.origen,
        cuentaId: valores.cuentaId,
        concepto: valores.concepto,
        ...(valores.tipo === "MERCANCIA" ? { monto: valores.monto } : {}),
      }),
    exito: (hoja) => `Hoja ${hoja.folio} creada.`,
  });

  async function enviar(valores: HojaFormulario) {
    const resultado = await crear.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !crear.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Nueva hoja de recuperación</DialogTitle>
          <DialogDescription>
            Solo cuentas vencidas, en pesos, con saldo y sin otra hoja abierta.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <Controller
            control={form.control}
            name="tipo"
            render={({ field }) => (
              <SegmentedControl<TipoHoja>
                etiqueta="Tipo de hoja"
                opciones={TIPOS.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_TIPO_HOJA[valor],
                }))}
                valor={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <CampoFormulario
            etiqueta="Cuenta vencida"
            htmlFor="hoja-cuenta"
            requerido
            error={errors.cuentaId?.message}
            ayuda={
              elegibles.length === 0 ? "No hay cuentas vencidas recuperables." : undefined
            }
          >
            <Controller
              control={form.control}
              name="cuentaId"
              render={({ field, fieldState }) => (
                <SelectorBuscable
                  id="hoja-cuenta"
                  opciones={elegibles.map((cuenta) => ({
                    valor: cuenta.id,
                    etiqueta: `${cuenta.folio} · ${nombreDe(cuenta.clienteId)}`,
                    descripcion: `Saldo ${formatMoneda(cuenta.saldo)}`,
                  }))}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Busca por folio o cliente"
                  aria-invalid={fieldState.error ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <Controller
            control={form.control}
            name="origen"
            render={({ field }) => (
              <SegmentedControl<OrigenHoja>
                etiqueta="Origen"
                opciones={ORIGENES.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_ORIGEN_HOJA[valor],
                }))}
                valor={field.value}
                onChange={field.onChange}
              />
            )}
          />
          {tipo === "MERCANCIA" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoFormulario
                etiqueta="Artículo"
                htmlFor="hoja-concepto"
                requerido
                error={errors.concepto?.message}
              >
                <Input id="hoja-concepto" {...form.register("concepto")} />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Valor del artículo"
                htmlFor="hoja-monto"
                requerido
                error={errors.monto?.message}
              >
                <Controller
                  control={form.control}
                  name="monto"
                  render={({ field, fieldState }) => (
                    <CampoMoneda
                      id="hoja-monto"
                      valor={field.value}
                      onChange={field.onChange}
                      aria-invalid={fieldState.error ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
            </div>
          ) : (
            <CampoFormulario
              etiqueta="Concepto"
              htmlFor="hoja-concepto"
              ayuda="Opcional: por omisión, «Saldo vencido de» y el folio."
              error={errors.concepto?.message}
            >
              <Input id="hoja-concepto" {...form.register("concepto")} />
            </CampoFormulario>
          )}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={crear.pendiente}
            textoGuardar="Crear hoja"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
