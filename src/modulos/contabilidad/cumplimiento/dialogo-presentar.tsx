"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { marcarPresentada } from "../datos/servicios";
import type { FilaCumplimiento } from "./agregados";
import {
  esquemaPresentar,
  type PresentarFormulario,
  type PresentarValidado,
} from "./esquemas";

/**
 * "Marcar como presentada": captura la fecha y el folio de acuse. Es lo único
 * que crea o actualiza un cumplimiento.
 */
export function DialogoPresentar({
  abierto,
  onAbiertoChange,
  fila,
  hoy,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  fila: FilaCumplimiento | undefined;
  hoy: FechaISO;
}) {
  const esquema = useMemo(() => esquemaPresentar(hoy), [hoy]);
  const form = useForm<PresentarFormulario, unknown, PresentarValidado>({
    resolver: zodResolver(esquema),
    defaultValues: { fecha: hoy, folioAcuse: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset({
        fecha: fila?.cumplimiento?.fechaPresentacion ?? hoy,
        folioAcuse: fila?.cumplimiento?.folioAcuse ?? "",
      });
    }
  }, [abierto, fila, hoy, form]);

  const presentar = useMutacion({
    ejecutar: ({
      elegida,
      valores,
    }: {
      elegida: FilaCumplimiento;
      valores: PresentarValidado;
    }) =>
      marcarPresentada(
        elegida.obligacion.id,
        elegida.periodo,
        valores.fecha,
        valores.folioAcuse || undefined,
      ),
    exito: "Obligación marcada como presentada.",
  });

  async function enviar(valores: PresentarValidado) {
    if (!fila) {
      return;
    }
    const resultado = await presentar.ejecutar({ elegida: fila, valores });
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !presentar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Marcar como presentada</DialogTitle>
          <DialogDescription>
            {fila
              ? `${fila.obligacion.nombre} · ${fila.etiquetaPeriodo} · vence el ${formatFecha(fila.fechaLimite)}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Fecha de presentación"
            htmlFor="presentar-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="presentar-fecha"
              type="date"
              max={hoy}
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Folio del acuse"
            htmlFor="presentar-acuse"
            error={errors.folioAcuse?.message}
            ayuda="Opcional. El número de operación que da el SAT."
          >
            <Input
              id="presentar-acuse"
              className="font-mono"
              aria-invalid={errors.folioAcuse ? true : undefined}
              {...form.register("folioAcuse")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={presentar.pendiente}
            textoGuardar="Marcar como presentada"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
