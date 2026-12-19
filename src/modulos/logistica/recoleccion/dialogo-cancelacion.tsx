"use client";

import { useEffect } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";

import { cancelarServicio } from "./datos/servicios";
import type { ServicioDeRecoleccion } from "./dominio/tipos";
import { esquemaCancelacion, type CancelacionFormulario } from "./esquemas";

/** «Cancelar servicio»: solo uno pendiente o asignado, con motivo (decisión 20). */
export function DialogoCancelacion({
  servicio,
  abierto,
  onAbiertoChange,
}: {
  servicio: ServicioDeRecoleccion;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<CancelacionFormulario>({
    resolver: zodResolver(esquemaCancelacion),
    defaultValues: { motivo: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset({ motivo: "" });
  }, [abierto, form]);

  const mutacion = useMutacion({
    ejecutar: (motivo: string) => cancelarServicio(servicio.id, motivo),
    exito: (cancelado) => `Se canceló el servicio ${cancelado.folio}.`,
  });

  async function enviar(valores: CancelacionFormulario) {
    const resultado = await mutacion.ejecutar(valores.motivo);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar servicio</DialogTitle>
          <DialogDescription>
            El servicio {servicio.folio} deja de estar programado. Con el camión en camino
            ya no se cancela.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="recoleccion-motivo-cancelacion"
            requerido
            error={errors.motivo?.message}
          >
            <Textarea
              id="recoleccion-motivo-cancelacion"
              rows={3}
              aria-invalid={errors.motivo ? true : undefined}
              {...form.register("motivo")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={mutacion.pendiente}
            textoGuardar="Cancelar servicio"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
