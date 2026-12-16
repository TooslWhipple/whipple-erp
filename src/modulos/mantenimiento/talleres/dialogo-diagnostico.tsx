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

import { diagnosticar } from "../datos/servicios-activos";
import type { Activo } from "../dominio/tipos";
import { esquemaDiagnostico, type DiagnosticoFormulario } from "./esquemas";

/** Diagnostica un activo por diagnosticar: queda diagnosticado, listo para abrir su orden. */
export function DialogoDiagnostico({
  activo,
  onCerrar,
}: {
  activo: Activo | undefined;
  onCerrar: () => void;
}) {
  const form = useForm<DiagnosticoFormulario>({
    resolver: zodResolver(esquemaDiagnostico),
    defaultValues: { diagnostico: "" },
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (entrada: { activoId: string; diagnostico: string }) =>
      diagnosticar(entrada.activoId, entrada.diagnostico),
    exito: (a) => `Se diagnosticó ${a.serie}.`,
  });

  useEffect(() => {
    if (activo) form.reset({ diagnostico: "" });
  }, [activo, form]);

  return (
    <Dialog
      open={activo !== undefined}
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Diagnosticar {activo?.serie}</DialogTitle>
          <DialogDescription>{activo?.descripcion}</DialogDescription>
        </DialogHeader>
        {activo ? (
          <form
            onSubmit={form.handleSubmit(async (valores) => {
              const resultado = await guardar.ejecutar({
                activoId: activo.id,
                diagnostico: valores.diagnostico,
              });
              if (resultado.ok) onCerrar();
            })}
            noValidate
            className="grid gap-4"
          >
            <CampoFormulario
              etiqueta="Diagnóstico"
              htmlFor="diagnostico-texto"
              requerido
              error={errors.diagnostico?.message}
            >
              <Textarea
                id="diagnostico-texto"
                rows={4}
                {...form.register("diagnostico")}
              />
            </CampoFormulario>
            <AccionesFormulario
              onCancelar={onCerrar}
              pendiente={guardar.pendiente}
              textoGuardar="Guardar diagnóstico"
            />
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
