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
import { formatFecha, formatNumero } from "@/nucleo/formato";

import { darSeguimiento } from "../datos/servicios";
import {
  ETIQUETA_CANAL_DE_ENCUESTA,
  ETIQUETA_TEMA_DE_ENCUESTA,
  type EncuestaDeSatisfaccion,
} from "../dominio/encuestas";
import {
  SEGUIMIENTO_INICIAL,
  esquemaSeguimiento,
  type SeguimientoFormulario,
} from "./esquemas";

/** «Dar seguimiento»: qué se hizo con un detractor (decisión 8). */
export function DialogoSeguimiento({
  encuesta,
  cliente,
  onCerrar,
}: {
  /** La encuesta del detractor; sin ella, el diálogo está cerrado. */
  encuesta: EncuestaDeSatisfaccion | undefined;
  cliente: string;
  onCerrar: () => void;
}) {
  const form = useForm<SeguimientoFormulario>({
    resolver: zodResolver(esquemaSeguimiento),
    defaultValues: SEGUIMIENTO_INICIAL,
  });
  const { errors } = form.formState;
  const abierto = encuesta !== undefined;

  useEffect(() => {
    if (abierto) form.reset(SEGUIMIENTO_INICIAL);
  }, [abierto, form]);

  const guardar = useMutacion({
    ejecutar: ({ encuestaId, nota }: { encuestaId: string; nota: string }) =>
      darSeguimiento(encuestaId, nota),
    exito: "Seguimiento guardado.",
  });

  async function enviar({ nota }: SeguimientoFormulario) {
    if (!encuesta) return;
    const resultado = await guardar.ejecutar({ encuestaId: encuesta.id, nota });
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => (abrir || guardar.pendiente ? undefined : onCerrar())}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dar seguimiento a {cliente}</DialogTitle>
          <DialogDescription>
            {encuesta
              ? `Calificó con ${formatNumero(encuesta.calificacion)} el tema ${ETIQUETA_TEMA_DE_ENCUESTA[encuesta.tema]} el ${formatFecha(encuesta.fecha)}. Canal: ${ETIQUETA_CANAL_DE_ENCUESTA[encuesta.canal]}.`
              : null}
          </DialogDescription>
        </DialogHeader>
        {encuesta?.comentario ? (
          <blockquote className="border-l-2 border-borde pl-3 text-sm text-texto-secundario">
            «{encuesta.comentario}»
          </blockquote>
        ) : null}
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nota"
            htmlFor="seguimiento-nota"
            requerido
            error={errors.nota?.message}
            ayuda="Qué se habló con el cliente y qué se acordó."
          >
            <Textarea
              id="seguimiento-nota"
              rows={3}
              aria-invalid={errors.nota ? true : undefined}
              {...form.register("nota")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar="Guardar seguimiento"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
