"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import {
  AccionesFormulario,
  CampoFormulario,
  DialogoConfirmar,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

function esquemaMotivo(mensajeVacio: string) {
  return z.object({
    motivo: z
      .string()
      .trim()
      .min(1, mensajeVacio)
      .max(300, "Usa un motivo de hasta 300 caracteres."),
  });
}

type MotivoFormulario = z.infer<ReturnType<typeof esquemaMotivo>>;

/**
 * Acción irreversible con motivo (perder un prospecto, rechazar una
 * cotización): primero pide el motivo y luego confirma con `DialogoConfirmar`.
 * `onConfirmar` devuelve `true` si la acción se hizo.
 */
export function DialogoMotivo({
  abierto,
  onCerrar,
  titulo,
  descripcion,
  marcador,
  mensajeVacio,
  tituloConfirmar,
  descripcionConfirmar,
  textoConfirmar,
  onConfirmar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  descripcion: string;
  marcador: string;
  mensajeVacio: string;
  tituloConfirmar: string;
  descripcionConfirmar: string;
  textoConfirmar: string;
  onConfirmar: (motivo: string) => Promise<boolean>;
}) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const esquema = useMemo(() => esquemaMotivo(mensajeVacio), [mensajeVacio]);
  const form = useForm<MotivoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: { motivo: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset({ motivo: "" });
    }
  }, [abierto, form]);

  function cerrarTodo() {
    setMotivo(null);
    onCerrar();
  }

  return (
    <>
      <Dialog
        open={abierto && motivo === null}
        onOpenChange={(abrir) => !abrir && cerrarTodo()}
      >
        <DialogContent ancho="sm">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>{descripcion}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit((valores) => setMotivo(valores.motivo))}
            noValidate
            className="grid gap-4"
          >
            <CampoFormulario
              etiqueta="Motivo"
              htmlFor="dialogo-motivo"
              requerido
              error={errors.motivo?.message}
            >
              <Textarea
                id="dialogo-motivo"
                placeholder={marcador}
                aria-invalid={errors.motivo ? true : undefined}
                {...form.register("motivo")}
              />
            </CampoFormulario>
            <AccionesFormulario
              onCancelar={cerrarTodo}
              pendiente={false}
              textoGuardar="Continuar"
            />
          </form>
        </DialogContent>
      </Dialog>
      <DialogoConfirmar
        abierto={abierto && motivo !== null}
        onAbiertoChange={(abrir) => !abrir && setMotivo(null)}
        destructivo
        titulo={tituloConfirmar}
        descripcion={descripcionConfirmar}
        textoConfirmar={textoConfirmar}
        onConfirmar={async () => {
          if (await onConfirmar(motivo ?? "")) {
            cerrarTodo();
          }
        }}
      />
    </>
  );
}
