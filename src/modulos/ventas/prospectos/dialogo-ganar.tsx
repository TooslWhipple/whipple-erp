"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { CampoFormulario } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { DIAS_CREDITO_POR_OMISION, ganarProspecto } from "../datos/servicios";
import type { Prospecto } from "../dominio/tipos";
import { esquemaGanar, type GanarFormulario } from "./esquemas";

function valoresIniciales(crearCliente: boolean): GanarFormulario {
  return { crearCliente, rfc: "", diasCredito: DIAS_CREDITO_POR_OMISION };
}

/**
 * Ganar un prospecto (decisión 6). Sin cliente ligado, ofrece crearlo en el
 * catálogo con sus datos y el RFC, solo a quien puede crear clientes.
 */
export function DialogoGanar({
  abierto,
  onAbiertoChange,
  prospecto,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  prospecto: Prospecto;
}) {
  const puedeCrearCliente = usePermiso("catalogos.clientes.crear");
  const ofreceCliente = puedeCrearCliente && prospecto.clienteId === undefined;
  const form = useForm<GanarFormulario>({
    resolver: zodResolver(esquemaGanar),
    defaultValues: valoresIniciales(ofreceCliente),
  });
  const { errors } = form.formState;
  const crearCliente = useWatch({ control: form.control, name: "crearCliente" });

  useEffect(() => {
    if (abierto) {
      form.reset(valoresIniciales(ofreceCliente));
    }
  }, [abierto, ofreceCliente, form]);

  const ganar = useMutacion({
    ejecutar: (valores: GanarFormulario) =>
      ganarProspecto(
        prospecto.id,
        ofreceCliente && valores.crearCliente
          ? { crearCliente: { rfc: valores.rfc, diasCredito: valores.diasCredito } }
          : {},
      ),
    exito: (salida) =>
      salida.cliente
        ? `Prospecto ganado. ${salida.cliente.nombre} ya está en clientes.`
        : "Prospecto ganado.",
  });

  async function enviar(valores: GanarFormulario) {
    const resultado = await ganar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !ganar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Ganar {prospecto.empresa}</DialogTitle>
          <DialogDescription>
            {prospecto.clienteId
              ? "El prospecto ya está ligado a un cliente del catálogo."
              : puedeCrearCliente
                ? "Puedes darlo de alta como cliente para cotizarle y facturarle."
                : "Pide a quien administra clientes que lo dé de alta para poder facturarle."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          {ofreceCliente ? (
            <>
              <Controller
                control={form.control}
                name="crearCliente"
                render={({ field }) => (
                  <label className="flex items-center gap-2.5 text-sm text-texto">
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(marcado) => field.onChange(marcado === true)}
                    />
                    Crear el cliente en el catálogo
                  </label>
                )}
              />
              {crearCliente ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <CampoFormulario
                    etiqueta="RFC"
                    htmlFor="ganar-rfc"
                    requerido
                    error={errors.rfc?.message}
                    ayuda="12 caracteres para persona moral; 13 para persona física."
                  >
                    <Input
                      id="ganar-rfc"
                      className="font-mono uppercase"
                      autoComplete="off"
                      aria-invalid={errors.rfc ? true : undefined}
                      {...form.register("rfc")}
                    />
                  </CampoFormulario>
                  <CampoFormulario
                    etiqueta="Días de crédito"
                    htmlFor="ganar-dias"
                    requerido
                    error={errors.diasCredito?.message}
                    ayuda="0 es de contado."
                  >
                    <Input
                      id="ganar-dias"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={180}
                      className="tabular-nums"
                      aria-invalid={errors.diasCredito ? true : undefined}
                      {...form.register("diasCredito", { valueAsNumber: true })}
                    />
                  </CampoFormulario>
                </div>
              ) : null}
            </>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={ganar.pendiente}
              onClick={() => onAbiertoChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={ganar.pendiente}>
              {ganar.pendiente ? "Guardando…" : "Marcar como ganado"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
