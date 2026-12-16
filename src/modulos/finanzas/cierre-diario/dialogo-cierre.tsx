"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import { diferenciaDeEfectivo, type EsperadoPorMetodo } from "../dominio/cierres";
import { cerrarDia } from "../datos/servicios-cierres";
import { COLOR_DIFERENCIA, tonoDeDiferencia } from "./agregados";
import { esquemaCierre, type CierreFormulario } from "./esquemas";

/**
 * Cerrar el propio día: se captura el efectivo entregado y se ve la
 * diferencia contra lo esperado antes de confirmar.
 */
export function DialogoCierre({
  abierto,
  onAbiertoChange,
  fecha,
  esperado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  fecha: FechaISO;
  esperado: EsperadoPorMetodo;
}) {
  const vacio: CierreFormulario = { efectivoEntregado: esperado.EFECTIVO, notas: "" };
  const form = useForm<CierreFormulario>({
    resolver: zodResolver(esquemaCierre),
    defaultValues: vacio,
  });
  const { errors } = form.formState;
  const entregado = useWatch({ control: form.control, name: "efectivoEntregado" });

  useEffect(() => {
    if (abierto) {
      form.reset({ efectivoEntregado: esperado.EFECTIVO, notas: "" });
    }
  }, [abierto, form, esperado.EFECTIVO]);

  const cerrar = useMutacion({
    ejecutar: (valores: CierreFormulario) =>
      cerrarDia({
        fecha,
        efectivoEntregado: valores.efectivoEntregado,
        notas: valores.notas,
      }),
    exito: "Día cerrado.",
  });

  async function enviar(valores: CierreFormulario) {
    const resultado = await cerrar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const diferencia = Number.isFinite(entregado)
    ? diferenciaDeEfectivo(esperado, entregado)
    : undefined;
  const tono = diferencia === undefined ? undefined : tonoDeDiferencia(diferencia);

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !cerrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Cerrar mi día</DialogTitle>
          <DialogDescription>
            {formatFecha(fecha)}: después ya no podrás registrar ni anular cobros de ese
            día.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <dl className="flex justify-between gap-4 rounded-lg bg-superficie-hundida px-3 py-2 text-sm">
            <dt className="text-texto-secundario">Efectivo esperado</dt>
            <dd>
              <MoneyAmount valor={esperado.EFECTIVO} className="font-medium" />
            </dd>
          </dl>
          <CampoFormulario
            etiqueta="Efectivo entregado"
            htmlFor="cierre-efectivo"
            requerido
            error={errors.efectivoEntregado?.message}
          >
            <Controller
              control={form.control}
              name="efectivoEntregado"
              render={({ field, fieldState }) => (
                <CampoMoneda
                  id="cierre-efectivo"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={fieldState.error ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <p className="text-sm">
            Diferencia:{" "}
            {diferencia === undefined || tono === undefined ? (
              "—"
            ) : (
              <MoneyAmount
                valor={diferencia}
                conSigno
                className={cn("font-medium", COLOR_DIFERENCIA[tono])}
              />
            )}
          </p>
          <CampoFormulario
            etiqueta="Notas"
            htmlFor="cierre-notas"
            error={errors.notas?.message}
          >
            <Textarea
              id="cierre-notas"
              placeholder="Por qué falta o sobra efectivo, si aplica."
              {...form.register("notas")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={cerrar.pendiente}
            textoGuardar="Cerrar el día"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
