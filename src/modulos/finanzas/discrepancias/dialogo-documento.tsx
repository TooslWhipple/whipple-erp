"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { campoFecha } from "../comun/esquemas";
import type { OrdenParaDocumento } from "../dominio/discrepancias";
import { capturarNotaDeCredito } from "../datos/servicios-discrepancias";

function esquemaNotaDeCredito(fechaHoy: FechaISO) {
  return z.object({
    folio: z.string().trim().min(1, "Escribe el folio de la nota de crédito."),
    fecha: campoFecha("Elige la fecha.").refine(
      (fecha) => fecha <= fechaHoy,
      "La fecha no puede ser futura.",
    ),
    total: z
      .number({ error: "Escribe el total." })
      .min(0.01, "El total debe ser mayor que cero."),
  });
}

type NotaFormulario = z.input<ReturnType<typeof esquemaNotaDeCredito>>;

/**
 * Captura de una nota de crédito del proveedor sobre la orden (decisión 13):
 * el ERP no la recibe del SAT, así que se anota con folio, fecha y total.
 */
export function DialogoDocumento({
  abierto,
  onAbiertoChange,
  orden,
  sugerido,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  orden: OrdenParaDocumento & { folio: string };
  /** El total que concilia la orden, si se facturó de más. */
  sugerido: number | undefined;
}) {
  const fechaHoy = hoy();
  const esquema = useMemo(() => esquemaNotaDeCredito(fechaHoy), [fechaHoy]);
  const vacio = useMemo(
    (): NotaFormulario => ({ folio: "", fecha: fechaHoy, total: sugerido ?? Number.NaN }),
    [fechaHoy, sugerido],
  );
  const form = useForm<NotaFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: vacio,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(vacio);
    }
  }, [abierto, form, vacio]);

  const capturar = useMutacion({
    ejecutar: (valores: NotaFormulario) => capturarNotaDeCredito(orden, valores),
    exito: "Nota de crédito capturada.",
  });

  async function enviar(valores: NotaFormulario) {
    const resultado = await capturar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !capturar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Capturar nota de crédito</DialogTitle>
          <DialogDescription>
            Orden <span className="font-mono">{orden.folio}</span>: resta de lo facturado.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Folio"
            htmlFor="nota-folio"
            requerido
            error={errors.folio?.message}
          >
            <Input
              id="nota-folio"
              aria-invalid={errors.folio ? true : undefined}
              {...form.register("folio")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor="nota-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="nota-fecha"
              type="date"
              max={fechaHoy}
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Total con IVA"
              htmlFor="nota-total"
              requerido
              error={errors.total?.message}
            >
              <Controller
                control={form.control}
                name="total"
                render={({ field, fieldState }) => (
                  <CampoMoneda
                    id="nota-total"
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={fieldState.error ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={capturar.pendiente}
              textoGuardar="Capturar nota"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
