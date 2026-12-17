"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import { solicitarGasolinaAdicional } from "../datos/traslados";
import { GASOLINA_VACIA, esquemaGasolina, type GasolinaFormulario } from "./esquemas";

/**
 * «Solicitar gasolina adicional»: pide un importe sobre el tope del mes. Es
 * una autorización; al autorizarse, el tope del mes sube en ese importe.
 */
export function DialogoGasolina({
  abierto,
  onAbiertoChange,
  vendedorId,
  restante,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  vendedorId: string;
  /** Lo que queda del tope del mes. */
  restante: number;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Solicitar gasolina adicional</DialogTitle>
          <DialogDescription>
            Te quedan {formatMoneda(restante)} del tope del mes. La solicitud se va a
            autorizar; al aprobarse, tu tope sube en ese importe.
          </DialogDescription>
        </DialogHeader>
        {abierto ? (
          <FormularioGasolina
            vendedorId={vendedorId}
            onTerminar={() => onAbiertoChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormularioGasolina({
  vendedorId,
  onTerminar,
}: {
  vendedorId: string;
  onTerminar: () => void;
}) {
  const form = useForm<GasolinaFormulario>({
    resolver: zodResolver(esquemaGasolina),
    defaultValues: GASOLINA_VACIA,
  });
  const { errors } = form.formState;
  const solicitar = useMutacion({
    ejecutar: solicitarGasolinaAdicional,
    exito: (autorizacion) => `Solicitud ${autorizacion.folio} enviada a autorizar.`,
  });

  async function enviar(valores: GasolinaFormulario) {
    const resultado = await solicitar.ejecutar({ vendedorId, ...valores });
    if (resultado.ok) onTerminar();
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
      <CampoFormulario
        etiqueta="Importe"
        htmlFor="gasolina-monto"
        requerido
        error={errors.monto?.message}
      >
        <Controller
          control={form.control}
          name="monto"
          render={({ field }) => (
            <CampoMoneda
              id="gasolina-monto"
              valor={Number.isFinite(field.value) ? field.value : undefined}
              onChange={(valor) => field.onChange(valor ?? Number.NaN)}
              aria-invalid={errors.monto ? true : undefined}
            />
          )}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Motivo"
        htmlFor="gasolina-motivo"
        requerido
        error={errors.motivo?.message}
      >
        <Textarea
          id="gasolina-motivo"
          rows={3}
          aria-invalid={errors.motivo ? true : undefined}
          {...form.register("motivo")}
        />
      </CampoFormulario>
      <AccionesFormulario
        onCancelar={onTerminar}
        pendiente={solicitar.pendiente}
        textoGuardar="Solicitar"
      />
    </form>
  );
}
