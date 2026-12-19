"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
  type OpcionSelector,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { generarContratoDeOficina } from "../datos/servicios";
import {
  DEPOSITO_MAXIMO_MESES,
  PLAZO_MAXIMO_MESES,
  PLAZO_MINIMO_MESES,
} from "../dominio/oficinas";
import type { Espacio, TarifaDeEspacio } from "../dominio/tipos";
import {
  contratoVacio,
  entradaDeContrato,
  esquemaContrato,
  type ContratoFormulario,
} from "./esquemas";

/**
 * «Generar contrato» de una oficina libre o apartada (decisión 7): cliente,
 * inicio, plazo y depósito. La renta es la del tarifario y no se edita; el
 * contrato nace firmado y, si la oficina estaba apartada, el apartado se libera.
 */
export function DialogoContrato({
  abierto,
  onAbiertoChange,
  espacio,
  tarifa,
  clientes,
  hoy,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  espacio: Espacio;
  tarifa?: TarifaDeEspacio;
  clientes: readonly OpcionSelector[];
  hoy: FechaISO;
}) {
  const form = useForm<ContratoFormulario>({
    resolver: zodResolver(esquemaContrato(hoy)),
    defaultValues: contratoVacio(hoy),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(contratoVacio(hoy));
  }, [abierto, form, hoy]);

  const generar = useMutacion({
    ejecutar: (valores: ContratoFormulario) =>
      generarContratoDeOficina(entradaDeContrato(espacio.id, valores)),
    exito: (contrato) => `Contrato ${contrato.folio} generado.`,
  });

  async function enviar(valores: ContratoFormulario) {
    const resultado = await generar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>{`Generar contrato de ${espacio.nombre}`}</DialogTitle>
          <DialogDescription>
            {tarifa
              ? `Renta de ${formatMoneda(tarifa.monto)} al mes, del tarifario de la sede. El contrato queda vigente al generarlo.`
              : "La sede no tiene tarifa para este tipo de oficina: no se puede rentar."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <CampoFormulario
                etiqueta="Cliente"
                htmlFor="contrato-cliente"
                requerido
                error={errors.clienteId?.message}
              >
                <Controller
                  control={form.control}
                  name="clienteId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="contrato-cliente"
                      opciones={clientes}
                      valor={field.value || undefined}
                      onChange={field.onChange}
                      marcador="Buscar cliente"
                      aria-invalid={errors.clienteId ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
            </div>
            <CampoFormulario
              etiqueta="Inicio"
              htmlFor="contrato-inicio"
              requerido
              error={errors.inicio?.message}
            >
              <Input
                id="contrato-inicio"
                type="date"
                min={hoy}
                aria-invalid={errors.inicio ? true : undefined}
                {...form.register("inicio")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Plazo (meses)"
              htmlFor="contrato-plazo"
              requerido
              error={errors.plazoMeses?.message}
              ayuda={`De ${PLAZO_MINIMO_MESES} a ${PLAZO_MAXIMO_MESES} meses.`}
            >
              <Input
                id="contrato-plazo"
                type="number"
                inputMode="numeric"
                min={PLAZO_MINIMO_MESES}
                max={PLAZO_MAXIMO_MESES}
                className="tabular-nums"
                aria-invalid={errors.plazoMeses ? true : undefined}
                {...form.register("plazoMeses", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Depósito (meses de renta)"
              htmlFor="contrato-deposito"
              requerido
              error={errors.depositoMeses?.message}
              ayuda={`De 0 a ${DEPOSITO_MAXIMO_MESES} meses.`}
            >
              <Input
                id="contrato-deposito"
                type="number"
                inputMode="numeric"
                min={0}
                max={DEPOSITO_MAXIMO_MESES}
                className="tabular-nums"
                aria-invalid={errors.depositoMeses ? true : undefined}
                {...form.register("depositoMeses", { valueAsNumber: true })}
              />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={generar.pendiente}
            textoGuardar="Generar contrato"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
